import { Link } from "react-router-dom";
import { waLink } from "../whatsapp";

/** Opens WhatsApp with a ready message, or points to the patient's details if the number can't be used. */
export default function WhatsApp({ patientId, phone, message, text = "WhatsApp" }: { patientId: number; phone: string | null; message: string; text?: string }) {
  const link = waLink(phone, message);
  return link ? (
    <a className="btn small" href={link} target="_blank" rel="noreferrer">{text}</a>
  ) : (
    <Link className="small" to={`/patients/${patientId}/edit`} title="WhatsApp needs a valid cell number">Fix number</Link>
  );
}
