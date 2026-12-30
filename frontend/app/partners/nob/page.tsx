import type { Metadata } from "next";
import { OtherBrandPage, otherBrandMetadata } from "../../platform/components";
import { partnerPage } from "../../platform/site";
import ProfessionalBodyPitch, { pitchMetadata } from "../ProfessionalBodyPitch";

/** Only for a brand that lists this page in `links.partners`. */
const enabled = Boolean(partnerPage("/partners/nob/"));

export const metadata: Metadata = enabled ? pitchMetadata("nob") : otherBrandMetadata();

export default function NobPartnershipPage() {
  return enabled ? <ProfessionalBodyPitch body="nob" /> : <OtherBrandPage />;
}
