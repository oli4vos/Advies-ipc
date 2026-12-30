import type { Metadata } from "next";
import { OtherBrandPage, otherBrandMetadata } from "../../platform/components";
import { partnerPage } from "../../platform/site";
import ProfessionalBodyPitch, { pitchMetadata } from "../ProfessionalBodyPitch";

/** Only for a brand that lists this page in `links.partners`. */
const enabled = Boolean(partnerPage("/partners/rb/"));

export const metadata: Metadata = enabled ? pitchMetadata("rb") : otherBrandMetadata();

export default function RbPartnershipPage() {
  return enabled ? <ProfessionalBodyPitch body="rb" /> : <OtherBrandPage />;
}
