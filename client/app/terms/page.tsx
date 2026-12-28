import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPage, { EmailLink, LegalSection } from '@/components/legal/LegalPage';
import { OPERATOR } from '@/lib/legal';

export const metadata: Metadata = {
  title: 'Terms of use | HandyMan',
  description: 'The rules for using HandyMan as a customer or a handyman.',
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use">
      <LegalSection title="The agreement">
        <p>
          These terms are between you and {OPERATOR.name}, {OPERATOR.address}, who runs HandyMan. By creating an account you
          agree to them and confirm you have read the <Link href="/privacy">privacy policy</Link>. You must be at least 18.
        </p>
      </LegalSection>

      <LegalSection title="What HandyMan does">
        <p>
          HandyMan helps customers find independent handymen nearby and follow a job from request to review. Handymen are
          not our employees or agents. The agreement for the work is between the customer and the handyman.
        </p>
        <p>
          We do not check identity, qualifications or insurance unless a profile clearly says so. Use your judgement before
          letting someone into your home or going to a job. HandyMan is not an emergency service: for fire, gas, or danger to
          life, call the emergency services.
        </p>
      </LegalSection>

      <LegalSection title="Prices and payment">
        <p>
          Prices in the app are starting fees to guide you. A handyman can propose an extra amount, and it applies only if the
          customer approves it. HandyMan does not take or hold payments. Customers pay handymen directly.
        </p>
      </LegalSection>

      <LegalSection title="Your account">
        <p>Give accurate details, keep your sign-in private, and do not use someone else’s account. You can delete your account at any time in Settings.</p>
      </LegalSection>

      <LegalSection title="Rules for everyone">
        <p>We have no tolerance for abusive people or content. Do not:</p>
        <ul>
          <li>harass, threaten, insult or discriminate against anyone;</li>
          <li>post sexual, violent, hateful or illegal content;</li>
          <li>lie about who you are, your skills or a job, or try to scam anyone;</li>
          <li>request or offer illegal or dangerous work;</li>
          <li>share or misuse someone’s address, phone number or location;</li>
          <li>leave fake ratings, or interfere with how the service works.</li>
        </ul>
        <p>
          You can report or block a person from the chat and from the job page. We aim to review reports within 24 hours. We
          may remove content, and suspend or close accounts that break these rules.
        </p>
      </LegalSection>

      <LegalSection title="Your content">
        <p>What you write stays yours. You allow us to store it and show it to the people it is meant for, so the service can work.</p>
      </LegalSection>

      <LegalSection title="Our responsibility">
        <p>
          We work to keep HandyMan available and safe, but we cannot promise it will always work or that every person will
          behave well. As far as the law allows, we are not responsible for the work, conduct or payment of customers and
          handymen, or for indirect losses. Nothing here limits rights or responsibility that the law does not allow us to
          limit.
        </p>
      </LegalSection>

      <LegalSection title="Changes and law">
        <p>
          If we change these terms in an important way, we will ask you to agree again in the app. These terms follow the laws
          of Kenya, and you keep any consumer protection you have where you live.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>Email <EmailLink /> or write to {OPERATOR.name}, {OPERATOR.address}.</p>
      </LegalSection>
    </LegalPage>
  );
}
