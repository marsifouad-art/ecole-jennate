import { useCallback, useEffect, useRef, useState } from "react";
import { setAuthSessionPersistence, supabase } from "./supabase";
import AuthScreen from "./AuthScreen";
import App from "./App";
import VirtualKeyboard from "./VirtualKeyboard";

export default function AuthGate() {
  const [loading, setLoading] = useState(true);
  const [loginLoading, setLoginLoading] = useState(false);
  const [session, setSession] = useState(null);
  const [membership, setMembership] = useState(null);
  const [error, setError] = useState("");

  const [recoveryMode, setRecoveryMode] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [recoveryError, setRecoveryError] = useState("");
  const [recoverySuccess, setRecoverySuccess] = useState("");

  const recoveryModeRef = useRef(false);

  const activateRecovery = useCallback((currentSession) => {
    recoveryModeRef.current = true;
    setRecoveryMode(true);
    setSession(currentSession);
    setMembership(null);
    setError("");
    setRecoveryError("");
    setRecoverySuccess("");
    setLoading(false);
  }, []);

  const loadMembership = useCallback(async (currentSession) => {
    if (!currentSession?.user?.id) {
      setSession(null);
      setMembership(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    const { data, error: membershipError } = await supabase
      .from("family_members")
      .select("family_id, role")
      .eq("user_id", currentSession.user.id)
      .maybeSingle();

    if (
      membershipError ||
      !data ||
      !["parent", "student"].includes(data.role)
    ) {
      await supabase.auth.signOut();
      setSession(null);
      setMembership(null);
      setError(
        membershipError
          ? "Impossible de vérifier votre accès. Réessayez."
          : "Ce compte n'est pas autorisé à accéder à cette application."
      );
      setLoading(false);
      return;
    }

    setSession(currentSession);
    setMembership(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    let mounted = true;

    // Détecter un lien de récupération expiré ou invalide.
    const hash = window.location.hash;

    if (
      hash.includes("error=access_denied") ||
      hash.includes("error_code=otp_expired")
    ) {
      setRecoveryError(
        "Ce lien de récupération a expiré ou a déjà été utilisé. Demandez un nouveau lien."
      );
    }

    async function initialize() {
      const { data, error: sessionError } =
        await supabase.auth.getSession();

      if (!mounted) return;

      if (sessionError) {
        setError("Impossible de récupérer la session.");
        setLoading(false);
        return;
      }

      if (!recoveryModeRef.current) {
        await loadMembership(data.session);
      }
    }

    initialize();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (!mounted) return;

      if (event === "PASSWORD_RECOVERY") {
        activateRecovery(newSession);
        return;
      }

      if (recoveryModeRef.current) {
        if (newSession) {
          setSession(newSession);
        }
        return;
      }

      if (!newSession) {
        setSession(null);
        setMembership(null);
        setLoading(false);
        return;
      }

      if (event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED") {
        if (event === "TOKEN_REFRESHED") {
          setSession(newSession);
        }
        return;
      }

      setTimeout(() => {
        if (mounted && !recoveryModeRef.current) {
          loadMembership(newSession);
        }
      }, 0);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadMembership, activateRecovery]);

  async function handleLogin(email, password, rememberSession) {
    setLoginLoading(true);
    setError("");

    await setAuthSessionPersistence(rememberSession);

    const { data, error: loginError } =
      await supabase.auth.signInWithPassword({ email, password });

    if (loginError) {
      setError("Adresse e-mail ou mot de passe incorrect.");
      setLoginLoading(false);
      return;
    }

    await loadMembership(data.session);
    setLoginLoading(false);
  }

  async function handlePasswordUpdate(event) {
    event.preventDefault();

    setRecoveryError("");
    setRecoverySuccess("");

    if (newPassword.length < 8) {
      setRecoveryError(
        "Le mot de passe doit contenir au moins 8 caractères."
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setRecoveryError("Les deux mots de passe ne correspondent pas.");
      return;
    }

    setRecoveryLoading(true);

    const { data, error: updateError } =
      await supabase.auth.updateUser({
        password: newPassword,
      });

    if (updateError) {
      setRecoveryError(
        "Impossible de modifier le mot de passe. Le lien est peut-être expiré. Demandez un nouveau lien."
      );
      setRecoveryLoading(false);
      return;
    }

    setRecoverySuccess("Votre mot de passe a été modifié avec succès.");

    recoveryModeRef.current = false;
    setRecoveryMode(false);
    setNewPassword("");
    setConfirmPassword("");

    // Supprimer les tokens de récupération de l'adresse.
    window.history.replaceState(
      {},
      document.title,
      window.location.pathname
    );

    await loadMembership(data.session);

    setRecoveryLoading(false);
  }

  async function handleLogout() {
    await supabase.auth.signOut();

    recoveryModeRef.current = false;
    setRecoveryMode(false);
    setSession(null);
    setMembership(null);
    setError("");
  }

  // Écran de chargement.
  if (loading) {
    return (
      <>
        <div className="auth-loading">
          <div className="auth-spinner" />
          <p>Chargement de votre espace...</p>
        </div>

        <VirtualKeyboard />
      </>
    );
  }

  // Formulaire spécial de récupération du mot de passe.
  if (recoveryMode) {
    return (
      <>
        <div className="auth-loading recovery-page">
          <form
            onSubmit={handlePasswordUpdate}
            className="recovery-card"
            style={{
              width: "min(420px, 92vw)",
              padding: "32px",
              borderRadius: "20px",
              background: "#171b38",
              border: "1px solid #343963",
              color: "#fff",
            }}
          >
            <h1 style={{ marginTop: 0 }}>
              Nouveau mot de passe
            </h1>

            <p style={{ color: "#aeb6d3" }}>
              Choisissez un nouveau mot de passe pour votre compte.
            </p>

            <label
              htmlFor="new-password"
              style={{ display: "block", marginTop: "22px" }}
            >
              Nouveau mot de passe
            </label>

            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="8 caractères minimum"
              minLength={8}
              required
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: "14px",
                marginTop: "8px",
                borderRadius: "10px",
                border: "1px solid #41486f",
                background: "#0d122b",
                color: "#fff",
              }}
            />

            <label
              htmlFor="confirm-password"
              style={{ display: "block", marginTop: "18px" }}
            >
              Confirmer le mot de passe
            </label>

            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) =>
                setConfirmPassword(event.target.value)
              }
              placeholder="Répétez le mot de passe"
              required
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: "14px",
                marginTop: "8px",
                borderRadius: "10px",
                border: "1px solid #41486f",
                background: "#0d122b",
                color: "#fff",
              }}
            />

            {recoveryError && (
              <p style={{ color: "#ff8585", marginTop: "16px" }}>
                {recoveryError}
              </p>
            )}

            {recoverySuccess && (
              <p style={{ color: "#63d9a0", marginTop: "16px" }}>
                {recoverySuccess}
              </p>
            )}

            <button
              type="submit"
              disabled={recoveryLoading}
              style={{
                width: "100%",
                padding: "15px",
                marginTop: "24px",
                border: 0,
                borderRadius: "10px",
                background: "linear-gradient(90deg, #a044ed, #5865f8)",
                color: "#fff",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {recoveryLoading
                ? "Modification..."
                : "Enregistrer le nouveau mot de passe"}
            </button>
          </form>
        </div>

        <VirtualKeyboard />
      </>
    );
  }

  // Écran de connexion.
  if (!session || !membership) {
    return (
      <>
        <AuthScreen
          onLogin={handleLogin}
          loading={loginLoading}
          error={error || recoveryError}
        />

        <VirtualKeyboard />
      </>
    );
  }

  // Application après connexion.
  return (
    <>
      <App
        userRole={membership.role}
        familyId={membership.family_id}
        currentUser={session.user}
        onLogout={handleLogout}
      />

      <VirtualKeyboard />
    </>
  );
}