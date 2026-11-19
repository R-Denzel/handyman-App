import Link from 'next/link';

export default function TermsPage() {
  return <main className="mx-auto max-w-3xl px-4 py-12 space-y-5">
    <h1 className="text-3xl font-bold">Service and payment terms</h1>
    <p>Handy Man connects customers with nearby service providers. A request becomes assigned when an eligible provider accepts it. Submitting a request does not guarantee a provider is available.</p>
    <p>Prices are shown in Ugandan shillings (UGX). The standard minimum service fee is UGX 20,000 per category unless a different configured fee is shown before booking. Review the displayed amount before submitting your request.</p>
    <p>Customers pay the handyman directly by cash or mobile money. The platform does not collect payments, hold money, or issue payment receipts. Confirm the recipient and agreed total with your provider before paying, and keep your payment record.</p>
    <p>A provider may request additional cost while work is in progress. The customer must approve or decline that request in the app. Work cannot be marked complete while an additional cost request is awaiting a decision.</p>
    <p>Customers may cancel pending or accepted jobs before work starts. Providers may release accepted jobs before starting work so another eligible provider can accept. For problems during work, contact the other participant and platform support.</p>
    <p>Providers supply their own profile information. The platform currently does not offer identity verification or background-check badges. Customers and providers should confirm the work, qualifications, access arrangements, and payment details before work begins.</p>
    <p>For service complaints, payment disagreements, account recovery, or requests to correct a job record, use the support contact at the bottom of this page. Support is handled manually.</p>
    <p>This service is for routine repair and maintenance requests. For an immediate danger or emergency, contact the appropriate local emergency service.</p>
    <Link href="/" className="inline-block text-primary-600 underline">Back to home</Link>
  </main>;
}
