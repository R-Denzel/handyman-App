import Link from 'next/link';

export default function PrivacyPage() {
  return <main className="mx-auto max-w-3xl px-4 py-12 space-y-5">
    <h1 className="text-3xl font-bold">Your information</h1>
    <p>Handy Man stores your name, email, hashed password, optional phone number, service profile, job details, messages, and location information to operate the service.</p>
    <p>Before a provider accepts a request, eligible nearby providers can see its description, service category, approximate location, and your name. Avoid putting sensitive information in the job description. After acceptance, the customer and assigned provider can see the job address and shared contact details.</p>
    <p>When the assigned provider opens an accepted or in-progress job, the app asks for location permission and shares location updates with the customer. Tracking stops when the job is no longer active or the provider leaves the job page. Previously saved job messages and location records remain in the database; there is currently no automatic deletion schedule.</p>
    <p>Public provider profiles show names, service categories, availability, biography, and completed job counts. They do not show private contact information or precise coordinates.</p>
    <p>Google Maps receives information needed to display maps. Gmail SMTP sends password recovery emails. Browser voice input depends on your browser’s speech service. If automatic categorization is used, the job description may be sent to the configured AI service; choosing a category in the booking form avoids that step.</p>
    <p>The app keeps a session token in your browser until you log out. Password recovery links expire after 15 minutes; changing your password invalidates existing sessions.</p>
    <p>For questions, corrections, or deletion requests, use the support contact shown at the bottom of this page. The platform operator handles these requests manually.</p>
    <Link href="/" className="inline-block text-primary-600 underline">Back to home</Link>
  </main>;
}
