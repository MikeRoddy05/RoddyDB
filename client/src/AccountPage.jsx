import { Database } from "lucide-react";

export default function AccountPage({ auth, onSignOut, databases, onOpenDatabase, onAuth }) {
  const profile = auth.user?.profile;
  const signedInAs = profile?.email || profile?.name || profile?.preferred_username || profile?.sub;

  async function signOut() {
    await onSignOut();
  }

  return <main className="main-content">
    <div className="overview account-page">
      <div className="overview-heading">
        <div><h1>Account</h1><p>Sign in to view the databases owned by your account.</p></div>
      </div>
      <section className="account-panel">
        <h2>Sign in or sign up</h2>
        {auth.isLoading ? <p>Loading sign-in status...</p> : auth.isAuthenticated ? <>
          <p>Signed in as <strong>{signedInAs || "your account"}</strong>.</p>
          <button type="button" className="cancel-button" onClick={signOut}>Sign out</button>
        </> : <>
          <p>Choose how you want to continue.</p>
          <div className="modal-actions">
            <button type="button" className="primary-button" onClick={() => onAuth("signin")}>Sign in</button>
            <button type="button" className="cancel-button" onClick={() => onAuth("signup")}>Sign up</button>
          </div>
        </>}
      </section>
      <section className="database-section account-owned">
        <h2>Databases owned by this profile</h2>
        {databases.length ? <div className="database-list">
          {databases.map((database) => <button type="button" className="database-row" key={database.id} onClick={() => onOpenDatabase(database.id)}>
            <Database size={21} className="database-icon" />
            <div className="database-info"><h3>{database.name}</h3><p>{database.description || "No database assigned to this profile yet."}</p></div>
          </button>)}
        </div> : <p>No databases assigned to this profile yet.</p>}
      </section>
    </div>
  </main>;
}
