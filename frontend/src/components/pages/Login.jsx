import React, { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { FiEye, FiEyeOff, FiLock } from "react-icons/fi";
import { FcGoogle } from "react-icons/fc";
import Button from "../Button";
import Container from "../Container";
import { useShop } from "../../context/ShopContext";
import { getErrorMessage } from "../../services/api";
import { resendVerificationRequest } from "../../services/authApi";
import { GoogleLogin } from "@react-oauth/google";

const privileges = [
  "01. Priority seasonal access",
  "02. Saved bag & multi-device sync",
  "03. Instant order concierge & tracking",
];

const Login = () => {
  const { login, googleLogin } = useShop();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showResend, setShowResend] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setError("");
    setSubmitting(true);

    try {
      await login(email, password);
      const destination =
        location.state?.from?.pathname || location.state?.from || "/profile";
      navigate(destination, { replace: true });
    } catch (loginError) {
      const msg = getErrorMessage(loginError, "Invalid email or password.");
      setError(msg);
      setShowResend (/verify/i.test(msg));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-[82vh] min-w-0 overflow-x-clip bg-[#F8F9FA] py-8 sm:py-12">
      <Container>
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:min-h-[72vh] lg:grid-cols-12">
          <aside className="hidden flex-col justify-between rounded-2xl bg-[#171512] p-10 text-white lg:col-span-5 lg:flex">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#C32929]">UOMO Private Client</p>
              <h1 className="mt-5 text-3xl font-medium leading-tight tracking-tight">Your archive, considered.</h1>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#B8B3AA]">Access your curated archive, saved wishlist, and complimentary express delivery.</p>
            </div>
            <div className="space-y-4 border-t border-white/15 pt-5">
              {privileges.map((privilege) => <p key={privilege} className="text-[10px] font-medium uppercase tracking-[0.13em] text-[#E5E0D8]">{privilege}</p>)}
            </div>
          </aside>

          <section className="min-w-0 rounded-2xl border border-[#EAEAEA] bg-white p-5 sm:p-8 lg:col-span-7 lg:p-10">
            <div className="inline-flex max-w-full rounded-full border border-[#E6E1D8] bg-[#F7F5F2] p-1">
              <Link to="/login" aria-current="page" className="cursor-pointer rounded-full bg-[#171512] px-4 py-2 text-[9px] font-semibold uppercase tracking-[0.14em] text-white sm:px-5 sm:text-[10px]">Sign in</Link>
              <Link to="/register" className="cursor-pointer rounded-full px-4 py-2 text-[9px] font-medium uppercase tracking-[0.14em] text-[#57524B] transition-colors hover:text-[#171512] sm:px-5 sm:text-[10px]">Create account</Link>
            </div>

            <div className="mt-7">
              <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#C32929]">Welcome back</p>
              <h2 className="mt-1.5 text-2xl font-medium tracking-tight sm:text-3xl">Sign in to your archive</h2>
              <p className="mt-2 text-xs leading-relaxed text-[#756F66]">Continue to your saved pieces, orders, and client details.</p>
            </div>

            {error && <p role="alert" className="mt-4 border border-[#E8C9C9] bg-[#FFF8F7] px-3.5 py-3 text-xs leading-relaxed text-[#9F1D2B]">{error}</p>}
{showResend && email && (
  <p role="alert" className="mt-4 border border-[#E8C9C9] bg-[#FFF8F7] px-3.5 py-3 text-xs leading-relaxed text-[#9F1D2B]">
    <button
      onClick={() => resendVerificationRequest(email).then(() => setError("Verification email resent.")).catch(() => setError("Failed to resend"))}
      className="text underline"
    >
      Resend Verification Email
    </button>
  </p>
)}

            <form onSubmit={submit} className="mt-6 space-y-4">
              <label className="block text-[10px] font-medium uppercase tracking-[0.14em] text-[#57524B]">
                Email address
                <input type="email" name="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" className="mt-1.5 w-full min-w-0 border border-[#DCD7CF] px-3.5 py-3.5 text-xs normal-case outline-none transition-colors focus:border-[#171512]" />
              </label>
              <label className="block text-[10px] font-medium uppercase tracking-[0.14em] text-[#57524B]">
                Password
                <span className="mt-1.5 flex min-w-0 items-center border border-[#DCD7CF] pr-2 focus-within:border-[#171512]">
                  <input type={showPassword ? "text" : "password"} name="password" required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Your password" className="w-full min-w-0 bg-transparent px-3.5 py-3.5 text-xs normal-case outline-none" />
                  <Button btnText={showPassword ? <FiEyeOff aria-hidden="true" /> : <FiEye aria-hidden="true" />} aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((visible) => !visible)} className="shrink-0 p-2 text-[#756F66]" />
                </span>
              </label>
              <div className="flex justify-end">
                <Link to="/forgot-password" className="cursor-pointer text-[10px] font-medium uppercase tracking-[0.12em] text-[#756F66] underline underline-offset-4 transition-colors hover:text-[#171512]">Forgot password?</Link>
              </div>
              <Button type="submit" disabled={submitting} btnText={<><FiLock aria-hidden="true" /> {submitting ? "Signing in..." : "Sign in to archive"}</>} className="flex w-full items-center justify-center gap-2 rounded-full bg-[#171512] py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-200 hover:bg-[#C32929] disabled:opacity-60" />
            </form>

            <div className="mt-5 min-w-0">
              <div className="flex min-w-0 items-center gap-3">
                <span className="h-px flex-1 bg-[#EAEAEA]" />
                <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#9A948B]">
                  OR
                </span>
                <span className="h-px flex-1 bg-[#EAEAEA]" />
              </div>
              <div className="group relative mt-5 w-full min-w-0 overflow-hidden rounded-full focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#171512]">
                <Button
                  type="button"
                  tabIndex={-1}
                  aria-hidden="true"
                  btnText={
                    <>
                      <FcGoogle aria-hidden="true" className="shrink-0 text-base" />
                      <span className="min-w-0 truncate">Continue with Google</span>
                    </>
                  }
                  className="flex h-12 w-full min-w-0 items-center justify-center gap-2.5 rounded-full border border-neutral-300 bg-white px-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#171512] transition-colors group-hover:border-[#171512] group-hover:bg-[#F7F5F2]"
                />
                <div className="pointer-events-auto absolute inset-0 z-10 opacity-0 [&>div]:h-full! [&>div]:w-full! [&>div>div]:h-full! [&>div>div]:w-full! [&>div>div>div]:h-full! [&>div>div>div]:w-full! [&_iframe]:h-full! [&_iframe]:w-full! [&_[role=button]]:h-full! [&_[role=button]]:w-full! [&_[role=button]]:max-w-none! [&_[role=button]]:min-w-0!">
                  <GoogleLogin
                    locale="en"
                    shape="pill"
                    size="large"
                    theme="outline"
                    width={400}
                    text="continue_with"
                    containerProps={{
                      className: "h-full! w-full!",
                      style: { width: "100%", height: "100%" },
                    }}
                    onSuccess={async (credentialResponse) => {
                      const credential = credentialResponse?.credential;
                      if (!credential) {
                        setError("Google sign-in did not return a credential. Please try again.");
                        return;
                      }
                      if (submitting) return;
                      setError("");
                      setShowResend(false);
                      setSubmitting(true);

                      try {
                        await googleLogin(credential);
                        const destination =
                          location.state?.from?.pathname || location.state?.from || "/profile";
                        navigate(destination, { replace: true });
                      } catch (googleError) {
                        setError(
                          getErrorMessage(googleError, "Google sign-in failed. Please try again."),
                        );
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    onError={() => {
                      setShowResend(false);
                      setError("Google sign-in failed. Please try again.");
                    }}
                  />
                </div>
              </div>
            </div>

            <p className="mt-5 text-center text-xs text-[#756F66]">New to UOMO? <Link to="/register" className="cursor-pointer font-medium text-[#171512] underline underline-offset-4">Create a private account</Link></p>
          </section>
        </div>
      </Container>
    </main>
  );
};

export default Login;
