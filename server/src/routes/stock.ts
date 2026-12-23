import { Router } from "express";
import { isDoctor } from "../auth.js";
import { all, get, insert, transaction, update } from "../db.js";
import { stockItemSchema, stockItemUpdateSchema, stockMovementSchema, stockTakeSchema } from "../schemas.js";
import { audit, HttpError, idParam, notFound, parse } from "../util.js";

/**
 * Stock is kept per surgery. The quantity of an item is always the sum of its movements,
 * so every change can be traced to a person and a time.
 */
export const stockRouter = Router();

interface Item {
  id: number;
  name: string;
  unit: string;
  reorder_level: number;
  active: number;
}

const loadItem = (id: number) => {
  const row = get<Item>("SELECT * FROM stock_items WHERE id = :id", { id });
  if (!row) throw notFound("Stock item");
  return row;
};

const loadLocation = (id: number) => {
  const row = get<{ id: number; name: string }>("SELECT id, name FROM locations WHERE id = :id", { id });
  if (!row) throw notFound("Surgery");
  return row;
};

const quantityOf = (itemId: number, locationId: number) =>
  get<{ n: number }>(
    "SELECT COALESCE(SUM(change), 0) AS n FROM stock_movements WHERE item_id = :itemId AND location_id = :locationId",
    { itemId, locationId },
  )!.n;

function checkName(name: string, ignoreId = 0) {
  if (get("SELECT id FROM stock_items WHERE name = :name COLLATE NOCASE AND id <> :ignoreId", { name, ignoreId })) {
    throw new HttpError(409, "There is already a stock item with that name.");
  }
}

stockRouter.get("/", (req, res) => {
  const location = loadLocation(idParam(req.query.location_id as string));
  res.json(
    all(
      `SELECT i.*, COALESCE((SELECT SUM(change) FROM stock_movements WHERE item_id = i.id AND location_id = :id), 0) AS quantity
       FROM stock_items i ORDER BY i.active DESC, i.name COLLATE NOCASE`,
      { id: location.id },
    ),
  );
});

stockRouter.get("/movements", (req, res) => {
  const location = loadLocation(idParam(req.query.location_id as string));
  res.json(
    all(
      `SELECT m.*, i.name AS item_name, i.unit, COALESCE(u.full_name, m.created_by) AS person
       FROM stock_movements m JOIN stock_items i ON i.id = m.item_id LEFT JOIN users u ON u.username = m.created_by
       WHERE m.location_id = :id ORDER BY m.id DESC LIMIT 200`,
      { id: location.id },
    ),
  );
});

stockRouter.post("/items", (req, res) => {
  const { location_id, quantity, ...data } = parse(stockItemSchema, req.body);
  const location = loadLocation(location_id);
  checkName(data.name);
  const id = transaction(() => {
    const newId = insert("stock_items", data);
    if (quantity > 0) {
      insert("stock_movements", { item_id: newId, location_id, kind: "opening", change: quantity, created_by: res.locals.user.username });
    }
    audit(res, "create", "stock item", newId, `${data.name}: ${quantity} at ${location.name}`);
    return newId;
  });
  res.status(201).json(loadItem(id));
});

stockRouter.put("/items/:id", (req, res) => {
  const id = idParam(req.params.id);
  const existing = loadItem(id);
  const data = parse(stockItemUpdateSchema, req.body);
  // Hiding an item would also hide missing stock, so that stays with the doctor.
  if (data.active !== undefined && Number(data.active) !== existing.active && !isDoctor(res)) {
    throw new HttpError(403, "Only the doctor can remove or restore a stock item.");
  }
  checkName(data.name, id);
  transaction(() => {
    update("stock_items", id, data);
    const removed = data.active === undefined || Number(data.active) === existing.active ? "" : data.active ? " (restored)" : " (removed)";
    audit(res, "update", "stock item", id, `${data.name}${removed}`);
  });
  res.json(loadItem(id));
});

/** Stock received, used or thrown away. */
stockRouter.post("/items/:id/movements", (req, res) => {
  const item = loadItem(idParam(req.params.id));
  const { location_id, kind, quantity, note } = parse(stockMovementSchema, req.body);
  const location = loadLocation(location_id);
  if (!item.active) throw new HttpError(409, `${item.name} has been removed from the stock list.`);
  transaction(() => {
    const current = quantityOf(item.id, location.id);
    if (kind !== "received" && quantity > current) {
      throw new HttpError(409, `Only ${current} of ${item.name} recorded at ${location.name}. If there is more on the shelf, do a stock take first.`);
    }
    const change = kind === "received" ? quantity : -quantity;
    insert("stock_movements", { item_id: item.id, location_id, kind, change, note, created_by: res.locals.user.username });
    audit(res, kind, "stock", item.id, `${item.name}: ${quantity} at ${location.name}${note ? ` (${note})` : ""}`);
  });
  res.status(201).json({ ...item, quantity: quantityOf(item.id, location.id) });
});

const TAKES = `SELECT t.*, COALESCE(u.full_name, t.created_by) AS person
               FROM stock_takes t LEFT JOIN users u ON u.username = t.created_by`;

const withLines = (take: Record<string, unknown>) => ({
  ...take,
  lines: all(
    `SELECT l.item_id, i.name AS item_name, i.unit, l.expected, l.counted
     FROM stock_take_lines l JOIN stock_items i ON i.id = l.item_id
     WHERE l.stock_take_id = :id ORDER BY i.name COLLATE NOCASE`,
    { id: take.id },
  ),
});

stockRouter.get("/takes", (req, res) => {
  const location = loadLocation(idParam(req.query.location_id as string));
  res.json(all(`${TAKES} WHERE t.location_id = :id ORDER BY t.id DESC LIMIT 20`, { id: location.id }).map(withLines));
});

/** Save a count: the recorded quantity of each counted item becomes what is on the shelf. */
stockRouter.post("/takes", (req, res) => {
  const { location_id, note, lines } = parse(stockTakeSchema, req.body);
  const location = loadLocation(location_id);
  if (new Set(lines.map((l) => l.item_id)).size !== lines.length) throw new HttpError(400, "An item was counted twice.");

  const id = transaction(() => {
    const created_by = res.locals.user.username;
    const takeId = insert("stock_takes", { location_id, note, created_by });
    const moved: string[] = [];
    let different = 0;
    for (const line of lines) {
      const item = loadItem(line.item_id);
      // Someone recorded stock in or out since the count sheet was opened.
      if (quantityOf(item.id, location_id) !== line.expected) moved.push(item.name);
      insert("stock_take_lines", { stock_take_id: takeId, item_id: item.id, expected: line.expected, counted: line.counted });
      if (line.counted !== line.expected) {
        different++;
        insert("stock_movements", {
          item_id: item.id, location_id, kind: "stock_take", change: line.counted - line.expected, stock_take_id: takeId, created_by,
        });
      }
    }
    if (moved.length) {
      throw new HttpError(409, `Stock was recorded in or out while you were counting: ${moved.join(", ")}. Check those counts, then save again.`);
    }
    audit(res, "create", "stock take", takeId, `${location.name}: ${lines.length} counted, ${different} different`);
    return takeId;
  });
  res.status(201).json(withLines(get(`${TAKES} WHERE t.id = :id`, { id })!));
});
