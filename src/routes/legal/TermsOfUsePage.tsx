import { LegalPage, ProjectContactLink } from "./LegalPage";

export default function TermsOfUsePage() {
  return (
    <LegalPage title="Terms of Use" lastUpdated="2026-11-30">
      <p>
        The SAAIS student project team operates the Student Academic Advising
        Information System (SAAIS) as a class project. It supports academic
        advising and record review for students, advisers, and authorized staff
        with provisioned accounts.
      </p>

      <section>
        <h2>Account access and responsibilities</h2>
        <p>
          An authorized staff member must create your account before you can
          sign in. Use your own institutional account and keep passwords,
          invitation links, and reset links private. Sign out when you finish on
          a shared device. If you suspect someone else has used your account,
          contact the project team promptly.
        </p>
        <p>
          Use only the access assigned to you. Students review their own
          information. Advisers and staff work with records and make changes
          only within their assigned duties and approvals.
        </p>
      </section>

      <section>
        <h2>Use of academic information</h2>
        <p>
          Use academic information only for authorized advising, record review,
          and related academic duties. Keep records confidential and share or
          export them only when authorized. Follow the applicable institutional
          procedures for corrections, approvals, and academic decisions.
        </p>
      </section>

      <section>
        <h2>Adviser assistant</h2>
        <p>
          Where enabled, the adviser assistant generates suggestions and draft
          notes that may be incomplete or incorrect. Advisers should verify them
          against the academic record and applicable rules before relying on
          them. Follow the applicable approval process for enrollment,
          clearance, and record changes.
        </p>
      </section>

      <section>
        <h2>Report an issue or ask a question</h2>
        <p>
          For incorrect records, access problems, or questions about these
          terms, email the project team at <ProjectContactLink />. Describe the
          issue and keep passwords, invitation links, and sensitive records out
          of your initial message.
        </p>
      </section>
    </LegalPage>
  );
}
