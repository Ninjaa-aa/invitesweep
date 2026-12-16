/** Shown before first use, in the README and in the store listing (GOAL.md §11). */
export const RISK_TEXT =
  "LinkedIn's User Agreement does not allow browser extensions that automate activity on its site. Using InviteSweep may lead LinkedIn to restrict your account. It works slowly, with daily limits, and stops at the first sign of rate limiting, but it cannot remove that risk. Use it at your own discretion. InviteSweep is not affiliated with or endorsed by LinkedIn.";

export function FirstRun(props: { onAccept(): void }) {
  return (
    <div className="card">
      <h2>Before you start</h2>
      <p>{RISK_TEXT}</p>
      <p className="muted">How InviteSweep keeps the risk low:</p>
      <ul className="muted">
        <li>One action at a time, 3 to 8 seconds apart, with longer breaks.</li>
        <li>Daily limits: 300 accepts or ignores and 100 withdrawals by default.</li>
        <li>It stops for 24 hours the moment LinkedIn asks it to slow down.</li>
        <li>You see and confirm every name before anything happens.</li>
        <li>Nothing leaves your browser. No servers, no analytics.</li>
      </ul>
      <button type="button" className="primary" onClick={props.onAccept}>
        I understand
      </button>
    </div>
  );
}
