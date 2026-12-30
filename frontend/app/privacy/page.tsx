import { PolicyPage, policyMetadata } from "../platform/components";

export const metadata = policyMetadata("privacy");

export default function Page() {
  return <PolicyPage id="privacy" />;
}
