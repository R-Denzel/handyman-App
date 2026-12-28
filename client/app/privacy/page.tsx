import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage, { EmailLink, LegalSection } from '@/components/legal/LegalPage';
import { OPERATOR } from '@/lib/legal';

export const metadata: Metadata = {
  title: 'Privacy policy | HandyMan',
  description: 'What HandyMan collects, why, who sees it, how long it is kept, and how to delete it.',
};

// Keep this true to the code. When the app starts collecting or sharing something
// new, update this page, the store privacy forms, and LEGAL_UPDATED together.
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      <LegalSection title="In short">
        <ul>
          <li>We collect what is needed to connect customers with handymen near them, and nothing for advertising.</li>
          <li>We do not sell your data, show ads or track you across other apps and websites.</li>
          <li>Your exact job address is shown to a handyman only after they accept your job.</li>
          <li>Live location is shared only when a handyman turns it on, and stops by itself.</li>
          <li>You can download or delete your data at any time in Settings.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Who we are">
        <p>
          HandyMan is a website and mobile app run by {OPERATOR.name}, {OPERATOR.address}. We are responsible for the
          personal data described here. For any privacy question or request, email <EmailLink />.
        </p>
      </LegalSection>

      <LegalSection title="What we collect and why">
        <p><strong>Account.</strong> Your name, email address, whether you are a customer or a handyman, and a phone number if you add one. If you use a password, we store only a scrambled (hashed) version of it. We use this to create your account, sign you in and let the other person on a job recognise and call you.</p>
        <p><strong>Google sign-in.</strong> If you choose “Continue with Google”, Google gives us your name, email address and Google account ID. We use them only to create your account and sign you in. We do not get your Google password, contacts or files. You can disconnect Google in Settings.</p>
        <p><strong>Handyman profile.</strong> Your bio, the services you offer, whether you are available, and the place you work from. Customers use this to find you.</p>
        <p><strong>Location.</strong> With your permission, the app reads your device location while it is open:</p>
        <ul>
          <li>to show handymen near you and fill in where a job is. You can type an address and coordinates instead;</li>
          <li>to save a home or work location, when you ask it to;</li>
          <li>to show a customer that their handyman is on the way, only after the handyman turns on trip sharing.</li>
        </ul>
        <p>We never collect location in the background when the app is closed.</p>
        <p><strong>Jobs.</strong> What you write about the job, its place, the service, prices, status and times.</p>
        <p><strong>Messages and reviews.</strong> The chat between the two people on a job, and the ratings and reviews you leave. Reviews are private: people see only an overall score.</p>
        <p><strong>Microphone.</strong> If you tap “Describe by voice”, your browser or phone turns your speech into text. We receive only the text. Your browser or phone maker (for example Google or Apple) may process the audio on its own servers under its own policy.</p>
        <p><strong>Safety reports.</strong> If someone reports a person, we store the reason, any details they add and up to 30 recent messages from that job’s chat, so we can look into it.</p>
        <p><strong>Technical data.</strong> Our hosting provider records basic connection data such as IP address, time and page requested, to run the service and keep it secure. We store a sign-in token on your device to keep you signed in. We do not use advertising or analytics cookies.</p>
        <p>Name, email and role are needed for an account, and a description and place are needed to request a job. Everything else is optional, but some features will not work without it.</p>
      </LegalSection>

      <LegalSection title="Our legal reasons">
        <p>
          We use account, job and message data to provide the service you asked for. We use device location, the microphone
          and AI suggestions only with your consent, which you can withdraw at any time in your device or app settings. We
          use technical data and safety reports because we have a legitimate interest in keeping people safe and the
          service secure. We may also use data where the law requires it.
        </p>
      </LegalSection>

      <LegalSection title="Who can see your data">
        <p><strong>Other people on HandyMan</strong></p>
        <ul>
          <li>Customers looking for help see a handyman’s name, bio, services, overall rating, number of jobs and an approximate area.</li>
          <li>Handymen near an open request see the customer’s name, overall rating, the description and an approximate area. The exact place is shown once they accept.</li>
          <li>Phone numbers are shown to the two people on a job only while it is accepted or under way.</li>
        </ul>
        <p><strong>Companies that help us run the service.</strong> They may use the data only for the task listed, and we expect them to protect it to the same standard as this policy.</p>
        <ul>
          <li>Vercel hosts the website and app server.</li>
          <li>Supabase hosts the database.</li>
          <li>Google handles “Continue with Google”, if you use it.</li>
          <li>OpenFreeMap (delivered through Cloudflare) or OpenStreetMap supplies the map. It receives your IP address and the map area you are looking at.</li>
          <li>OSRM, a road routing service, receives the shared trip position and the job’s position to work out the arrival time. It gets no names or account details.</li>
          <li>OpenAI receives the text of your job description to suggest a service type, only if you turn on AI suggestions in Settings. It does not get your name, contact details or location unless you write them in the description.</li>
          <li>An email provider sends password reset emails.</li>
        </ul>
        <p>If you tap “Get directions”, a separate map website or app opens with the job’s position, under its own privacy policy.</p>
        <p>We may also share data if the law requires it, or to protect someone from harm.</p>
      </LegalSection>

      <LegalSection title="Where data is kept">
        <p>
          Our providers may store and process data outside Uganda and Kenya, including in the European Union and the
          United States. By creating an account you agree to this. We choose established providers that commit to
          protecting personal data.
        </p>
      </LegalSection>

      <LegalSection title="How long we keep it">
        <ul>
          <li>Account, profile, jobs, messages and reviews: until you delete your account.</li>
          <li>Trip positions: deleted when the handyman stops sharing or starts the job. Sharing ends by itself after 2 hours.</li>
          <li>Safety reports: up to 12 months.</li>
          <li>Password reset links: they stop working after 1 hour.</li>
          <li>Backups and connection records kept by our providers: up to about 30 days after deletion.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Deleting your account">
        <p>
          Go to Settings, then “Delete account”, or open <Link href="/delete-account">the account deletion page</Link>. It
          happens straight away and cannot be undone. That page explains what is deleted and the little that is kept.
        </p>
      </LegalSection>

      <LegalSection title="Your rights">
        <p>You can:</p>
        <ul>
          <li>see and download your data (Settings, “Download my data”);</li>
          <li>correct your data on your profile, or by emailing us;</li>
          <li>delete your data, or ask us to stop or limit using it;</li>
          <li>withdraw consent for location, microphone or AI suggestions.</li>
        </ul>
        <p>
          We reply to emailed requests within 30 days, and may first check that the account is yours. You can also complain
          to the Personal Data Protection Office in Uganda, the Office of the Data Protection Commissioner in Kenya, or the
          authority where you live.
        </p>
      </LegalSection>

      <LegalSection title="Security">
        <p>
          Data travels over encrypted connections, passwords are hashed, and access to the database is restricted. No
          system is perfectly secure. If a breach puts your data at risk, we will tell the authorities and you as the law
          requires.
        </p>
      </LegalSection>

      <LegalSection title="Children">
        <p>HandyMan is for people aged 18 and over. We do not knowingly collect children’s data. If you think a child has an account, email us and we will delete it.</p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>We will update this page when our practices change, and tell you in the app before any important change takes effect.</p>
      </LegalSection>
    </LegalPage>
  );
}
