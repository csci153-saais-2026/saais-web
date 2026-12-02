import { LegalPage, ProjectContactLink } from "./LegalPage";

export default function PrivacyPolicyPage() {
  return (
    <LegalPage title="Privacy Policy" lastUpdated="2026-11-30">
      <p>
        The Student Academic Advising Information System (SAAIS) is a class
        project operated by the SAAIS student project team. The project owner
        reports that the current academic records are test data. The team is
        confirming which account details are real and who is legally responsible
        for each dataset as the personal information controller.
      </p>

      <section>
        <h2>What information SAAIS uses and why</h2>
        <ul>
          <li>
            Authorized staff provision accounts using profile details,
            institutional email addresses, role assignments, and department or
            college affiliations. SAAIS uses these details to invite users,
            verify eligibility, and grant the appropriate access.
          </li>
          <li>
            Authorized users enter or import student numbers, enrollment
            history, grades, and other academic records. SAAIS combines these
            records with curricula, advising plans, and notes to track academic
            progress and support advising. Users can also upload student profile
            photos.
          </li>
          <li>
            SAAIS generates notifications for account and advising activity and
            records audit events such as sign-ins, record views, and changes so
            authorized staff can review activity.
          </li>
        </ul>
        <p>
          The responsible controller and privacy adviser still need to confirm
          the lawful basis for each purpose, including the handling of education
          records as sensitive personal information.
        </p>
      </section>

      <section>
        <h2>Who can access information</h2>
        <p>
          Students can view their own records. Advisers can see records covered
          by their assignments. Department staff, department heads, and deans
          can access information within their assigned roles and organizational
          scope. Administrators can manage accounts and role assignments and
          review system activity as their permissions allow.
        </p>
        <p>
          SAAIS uses Supabase for authentication and backend services.
          Authentication checks, role-based permissions, and database row-level
          security restrict access. The final policy will identify the verified
          hosting regions, recipients, subprocessors, and any applicable
          cross-border transfers and safeguards.
        </p>
      </section>

      <section>
        <h2>Sign-in, browser storage, and email</h2>
        <p>
          Supabase handles password sign-in and, where enabled, Google sign-in.
          Google provides identity information to Supabase, including your
          verified email address, which SAAIS uses to match you to a provisioned
          institutional account.
        </p>
        <p>
          SAAIS stores sign-in information in your browser's local storage when
          you choose to stay signed in, or in session storage otherwise. The
          sidebar uses a seven-day <code>sidebar_state</code> cookie to remember
          whether it is expanded.
        </p>
        <p>
          The project uses a separate Google OAuth project for the Gmail sender.
          Its documented <code>gmail.send</code> permission lets the project
          mailbox send account invitations with setup links and notification
          alerts that direct recipients to sign in.
        </p>
      </section>

      <section>
        <h2>Adviser assistant</h2>
        <p>
          When an authorized adviser uses the assistant, SAAIS can send the
          question, conversation history, and selected academic details such as
          grades, units, and curriculum progress to the configured AI provider.
          The project owner reports that NVIDIA and Google Gemini are enabled.
          The team still needs to verify which provider receives each request,
          what each provider keeps, and whether those transfers are authorized.
        </p>
      </section>

      <section>
        <h2>Retention and disposal</h2>
        <p>
          The project team is reviewing a plan to archive academic records and
          adviser notes after graduation. Access to archived records, disposal
          dates, and exceptions still need confirmation. The team also needs to
          establish how long to keep audit logs, invitations, email records,
          assistant history, staff accounts, and backups.
        </p>
      </section>

      <section>
        <h2>Your rights and how to contact us</h2>
        <p>
          The Philippine Data Privacy Act and its implementing rules recognize
          rights to be informed, access personal data, correct inaccuracies,
          object to processing, request erasure or blocking, obtain a portable
          copy where applicable, seek damages, and file a complaint. Conditions
          apply to individual rights. The law also limits some rights for
          qualifying research and certain investigations.
        </p>
        <p>
          For privacy questions or to start a request, email the project team at{" "}
          <ProjectContactLink />. Describe what you need and keep passwords and
          sensitive records out of your initial message. The team is confirming
          who handles requests, how it verifies identity, and how it responds.
        </p>
        <p>
          The National Privacy Commission explains{" "}
          <a href="https://privacy.gov.ph/data-subject-rights/">
            your privacy rights
          </a>{" "}
          and provides instructions for{" "}
          <a href="https://privacy.gov.ph/file-a-complaint-2/">
            filing a privacy complaint
          </a>
          .
        </p>
      </section>
    </LegalPage>
  );
}
