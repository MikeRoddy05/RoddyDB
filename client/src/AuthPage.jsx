import { useEffect, useState } from "react";
import {
  AuthenticationDetails,
  CognitoUser,
  CognitoUserAttribute,
  CognitoUserPool
} from "amazon-cognito-identity-js";

export default function AuthPage({ mode, onBack }) {
  const [authConfig, setAuthConfig] = useState(null);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmationCode, setConfirmationCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [pendingChallenge, setPendingChallenge] = useState(null);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/auth/config")
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load authentication configuration.");
        setAuthConfig(await response.json());
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : "Could not load authentication."));
  }, []);

  function pool() {
    if (!authConfig) throw new Error("Authentication is not configured.");
    return new CognitoUserPool({ UserPoolId: authConfig.userPoolId, ClientId: authConfig.clientId });
  }

  function createCognitoUser() {
    return new CognitoUser({ Username: username.trim(), Pool: pool() });
  }

  async function createRoddySession(session) {
    const response = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        accessToken: session.getAccessToken().getJwtToken(),
        idToken: session.getIdToken().getJwtToken(),
        refreshToken: session.getRefreshToken().getToken()
      })
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error || "Could not create the local session.");
    }
    window.location.assign("/");
  }

  function callbacks(cognitoUser) {
    return {
      onSuccess: (session) => {
        setBusy(false);
        createRoddySession(session).catch((reason) => setError(reason.message));
      },
      onFailure: (reason) => {
        setBusy(false);
        setError(reason.message || "Authentication failed.");
      },
      newPasswordRequired: (requiredAttributes, userAttributes) => {
        void requiredAttributes;
        setBusy(false);
        setPendingChallenge(cognitoUser);
        setFirstName(userAttributes?.given_name || "");
        setLastName(userAttributes?.family_name || "");
        setEmail(userAttributes?.email || (email.includes("@") ? email : ""));
      }
    };
  }

  function signIn(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const cognitoUser = createCognitoUser();
      cognitoUser.authenticateUser(
        new AuthenticationDetails({ Username: username.trim(), Password: password }),
        callbacks(cognitoUser)
      );
    } catch (reason) {
      setBusy(false);
      setError(reason instanceof Error ? reason.message : "Could not start sign-in.");
    }
  }

  function completeNewPassword(event) {
    event.preventDefault();
    setError("");
    if (newPassword !== confirmNewPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    pendingChallenge.completeNewPasswordChallenge(
      newPassword,
      {
        given_name: firstName.trim(),
        family_name: lastName.trim(),
        email: email.trim(),
        preferred_username: username.trim()
      },
      callbacks(pendingChallenge)
    );
  }

  function signUp(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const attributes = [
      new CognitoUserAttribute({ Name: "email", Value: email.trim() }),
      new CognitoUserAttribute({ Name: "given_name", Value: firstName.trim() }),
      new CognitoUserAttribute({ Name: "family_name", Value: lastName.trim() }),
      new CognitoUserAttribute({ Name: "preferred_username", Value: username.trim() })
    ];
    pool().signUp(username.trim(), password, attributes, null, (reason, result) => {
      setBusy(false);
      if (reason) {
        setError(reason.message || "Could not create account.");
        return;
      }
      setNeedsConfirmation(!result.userConfirmed);
      if (result.userConfirmed) window.location.assign("/");
    });
  }

  function confirmSignUp(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    createCognitoUser().confirmRegistration(confirmationCode.trim(), true, (reason) => {
      setBusy(false);
      if (reason) {
        setError(reason.message || "Could not confirm account.");
        return;
      }
      setNeedsConfirmation(false);
      setError("Account confirmed. You can now sign in.");
    });
  }

  function resendCode() {
    setError("");
    createCognitoUser().resendConfirmationCode((reason) => {
      if (reason) setError(reason.message || "Could not resend confirmation code.");
      else setError("A new confirmation code was sent.");
    });
  }

  const isSignUp = mode === "signup";

  return <main className="main-content">
    <div className="overview account-page">
      <div className="overview-heading">
        <div><h1>{isSignUp ? "Sign up" : "Sign in"}</h1><p>{isSignUp ? "Create your RoddyDB account." : "Access your RoddyDB account."}</p></div>
      </div>
      <section className="account-panel">
        {pendingChallenge ? <form onSubmit={completeNewPassword}>
          <h2>Create a new password</h2>
          <label>First name<input value={firstName} onChange={(event) => setFirstName(event.target.value)} autoComplete="given-name" required /></label>
          <label>Last name<input value={lastName} onChange={(event) => setLastName(event.target.value)} autoComplete="family-name" required /></label>
          <label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></label>
          <label>New password<input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" required /></label>
          <label>Confirm new password<input type="password" value={confirmNewPassword} onChange={(event) => setConfirmNewPassword(event.target.value)} autoComplete="new-password" required /></label>
          <div className="modal-actions"><button type="submit" className="primary-button" disabled={busy}>Set password</button></div>
        </form> : needsConfirmation ? <form onSubmit={confirmSignUp}>
          <h2>Confirm your account</h2>
          <p>Enter the confirmation code sent to {email || "your email"}.</p>
          <label>Confirmation code<input value={confirmationCode} onChange={(event) => setConfirmationCode(event.target.value)} required /></label>
          <div className="modal-actions">
            <button type="submit" className="primary-button" disabled={busy}>Confirm</button>
            <button type="button" className="cancel-button" onClick={resendCode}>Resend code</button>
          </div>
        </form> : isSignUp ? <form onSubmit={signUp}>
          <h2>Create account</h2>
          <label>Username<input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required /></label>
          <label>First name<input value={firstName} onChange={(event) => setFirstName(event.target.value)} autoComplete="given-name" required /></label>
          <label>Last name<input value={lastName} onChange={(event) => setLastName(event.target.value)} autoComplete="family-name" required /></label>
          <label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></label>
          <label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" required /></label>
          <div className="modal-actions"><button type="submit" className="primary-button" disabled={busy || !authConfig}>Sign up</button></div>
        </form> : <form onSubmit={signIn}>
          <h2>Account sign in</h2>
          <label>Username or email<input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required /></label>
          <label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required /></label>
          <div className="modal-actions"><button type="submit" className="primary-button" disabled={busy || !authConfig}>Sign in</button></div>
        </form>}
        {error && <p role="alert">{error}</p>}
        <button type="button" className="cancel-button" onClick={onBack}>Back to account</button>
      </section>
    </div>
  </main>;
}
