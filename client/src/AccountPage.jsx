import { useState } from "react";
import { Database } from "lucide-react";

export default function AccountPage({ auth, onSignOut, databases, onOpenDatabase }) {
  const [authError, setAuthError] = useState("");
  const profile = auth.user?.profile;
  const signedInAs = profile?.email || profile?.name || profile?.preferred_username || profile?.sub;

  async function signIn() {
    setAuthError("");
    try {
      await auth.signinRedirect();
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Could not start sign-in.");
    }
  }

  async function signOut() {
    setAuthError("");
    try {
      await onSignOut();
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Could not sign out.");
    }
  }

  return <main className="main-content">
    <div className="overview account-page">
      <div className="overview-heading">
        <div><h1>Account</h1><p>Sign in to view the databases owned by your account.</p></div>
      </div>
      <section className="account-panel">
        <h2>Amazon Cognito sign-in</h2>
        {auth.isLoading ? <p>Loading sign-in status...</p> : auth.isAuthenticated ? <>
          <p>Signed in as <strong>{signedInAs || "your Cognito account"}</strong>.</p>
          <button type="button" className="cancel-button" onClick={signOut}>Sign out</button>
        </> : <>
          <p>Sign in to connect your Cognito account to this workspace.</p>
          <div className="modal-actions">
            <button type="button" className="primary-button" onClick={signIn}>Sign in</button>
            <button type="button" className="cancel-button">Sign up</button>
          </div>
        </>}
        {(auth.error || authError) && <p role="alert">Authentication error: {authError || auth.error.message}</p>}
      </section>
      <section className="database-section account-owned">
        <h2>Databases owned by this profile</h2>
        {databases.length ? <div className="database-list">
          {databases.map((database) => <button type="button" className="database-row" key={database.id} onClick={() => onOpenDatabase(database.id)}>
            <Database size={21} className="database-icon" />
            <div className="database-info"><h3>{database.name}</h3><p>{database.description || "No description"}</p></div>
          </button>)}
        </div> : <p>No databases assigned to this profile yet.</p>}
      </section>
    </div>
  </main>;
}
