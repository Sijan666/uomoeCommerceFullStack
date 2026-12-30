import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { FiEye, FiEyeOff, FiLock } from "react-icons/fi";
import { FcGoogle } from "react-icons/fc";
import { GoogleLogin } from "@react-oauth/google";
import Button from "../Button";
import Container from "../Container";
import { useShop } from "../../context/ShopContext";
import { getErrorMessage } from "../../services/api";

const privileges = [
  "01. Priority seasonal access",
  "02. Saved bag & multi-device sync",
  "03. Instant order concierge & tracking",
];

const Register = () => {
  const { register, googleLogin } = useShop();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const password = String(values.get("password") || "");
    const confirmation = String(values.get("confirmPassword") || "");
    setError("");
    setMessage("");

    if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(password)) {
      setError(
        "Use at least 8 characters with at least one letter and one number.",
      );
      return;
    }

    if (password !== confirmation) {
      setError("Your passwords do not match. Please try again.");
      return;
    }

    const email = String(values.get("email") || "").trim().toLowerCase();
    setSubmitting(true);

    try {
      const response = await register({
        name: String(values.get("name") || "").trim(),
        email,
        phone: String(values.get("phone") || "").trim(),
        password,
      });
      setRegisteredEmail(email);
      setMessage(response?.message || "Registration successful. Please check your email for verification.");
      form.reset();
    } catch (registerError) {
      setError(getErrorMessage(registerError, "We could not create your account. Please try again."));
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
              <h1 className="mt-5 text-3xl font-medium leading-tight tracking-tight">A more personal archive.</h1>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#B8B3AA]">Create your account for a considered edit of saved pieces, order details, and client services.</p>
            </div>
            <div className="space-y-4 border-t border-white/15 pt-5">
              {privileges.map((privilege) => <p key={privilege} className="text-[10px] font-medium uppercase tracking-[0.13em] text-[#E5E0D8]">{privilege}</p>)}
            </div>
          </aside>

          <section className="min-w-0 rounded-2xl border border-[#EAEAEA] bg-white p-5 sm:p-8 lg:col-span-7 lg:p-10">
            <div className="inline-flex max-w-full rounded-full border border-[#E6E1D8] bg-[#F7F5F2] p-1">
              <Link to="/login" className="cursor-pointer rounded-full px-4 py-2 text-[9px] font-medium uppercase tracking-[0.14em] text-[#57524B] transition-colors hover:text-[#171512] sm:px-5 sm:text-[10px]">Sign in</Link>
              <Link to="/register" aria-current="page" className="cursor-pointer rounded-full bg-[#171512] px-4 py-2 text-[9px] font-semibold uppercase tracking-[0.14em] text-white sm:px-5 sm:text-[10px]">Create account</Link>
            </div>

            <div className="mt-7">
              <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#C32929]">Become a private client</p>
              <h2 className="mt-1.5 text-2xl font-medium tracking-tight sm:text-3xl">Create your account</h2>
              <p className="mt-2 text-xs leading-relaxed text-[#756F66]">A personal place for your saved archive and future orders.</p>
            </div>

            {error && <p role="alert" className="mt-5 border border-[#E8C9C9] bg-[#FFF8F7] px-3.5 py-3 text-xs leading-relaxed text-[#9F1D2B]">{error}</p>}
            {message && (
              <p role="status" className="mt-5 border border-[#DCD7CF] bg-[#F7F5F2] px-3.5 py-3 text-xs leading-relaxed text-[#171512]">
                {message}{" "}
                <Link to="/verify-email" state={{ email: registeredEmail }} className="cursor-pointer font-medium underline underline-offset-4">Resend verification email</Link>
              </p>
            )}

            <form onSubmit={submit} className="mt-6 space-y-4">
              <label className="block text-[10px] font-medium uppercase tracking-[0.14em] text-[#57524B]">
                Full name
                <input type="text" name="name" required autoComplete="name" className="mt-1.5 w-full min-w-0 border border-[#DCD7CF] px-3.5 py-3.5 text-xs normal-case outline-none transition-colors focus:border-[#171512]" />
              </label>
              <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block min-w-0 text-[10px] font-medium uppercase tracking-[0.14em] text-[#57524B]">
                  Email address
                  <input type="email" name="email" required autoComplete="email" className="mt-1.5 w-full min-w-0 border border-[#DCD7CF] px-3.5 py-3.5 text-xs normal-case outline-none transition-colors focus:border-[#171512]" />
                </label>
                <label className="block min-w-0 text-[10px] font-medium uppercase tracking-[0.14em] text-[#57524B]">
                  Phone <span className="font-normal normal-case tracking-normal text-[#9A948B]">(optional)</span>
                  <input type="tel" name="phone" autoComplete="tel" className="mt-1.5 w-full min-w-0 border border-[#DCD7CF] px-3.5 py-3.5 text-xs normal-case outline-none transition-colors focus:border-[#171512]" />
                </label>
              </div>
              <label className="block text-[10px] font-medium uppercase tracking-[0.14em] text-[#57524B]">
                Password
                <span className="mt-1.5 flex min-w-0 items-center border border-[#DCD7CF] pr-2 focus-within:border-[#171512]">
                  <input type={showPassword ? "text" : "password"} name="password" required minLength={8} autoComplete="new-password" aria-describedby="password-requirements" className="w-full min-w-0 bg-transparent px-3.5 py-3.5 text-xs normal-case outline-none" />
                  <Button btnText={showPassword ? <FiEyeOff aria-hidden="true" /> : <FiEye aria-hidden="true" />} aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((visible) => !visible)} className="shrink-0 p-2 text-[#756F66]" />
                </span>
                <span id="password-requirements" className="mt-1.5 block text-[10px] font-normal normal-case tracking-normal text-[#756F66]">
                  At least 8 characters, including at least one letter and one number.
                </span>
              </label>
              <label className="block text-[10px] font-medium uppercase tracking-[0.14em] text-[#57524B]">
                Confirm password
                <span className="mt-1.5 flex min-w-0 items-center border border-[#DCD7CF] pr-2 focus-within:border-[#171512]">
                  <input type={showConfirmation ? "text" : "password"} name="confirmPassword" required minLength={8} autoComplete="new-password" className="w-full min-w-0 bg-transparent px-3.5 py-3.5 text-xs normal-case outline-none" />
                  <Button btnText={showConfirmation ? <FiEyeOff aria-hidden="true" /> : <FiEye aria-hidden="true" />} aria-label={showConfirmation ? "Hide confirmation password" : "Show confirmation password"} onClick={() => setShowConfirmation((visible) => !visible)} className="shrink-0 p-2 text-[#756F66]" />
                </span>
              </label>
              <p className="text-[11px] leading-relaxed text-[#8A8A8A]">We will email you a secure verification link. Your password is encrypted and never stored in this browser.</p>
              <Button type="submit" disabled={submitting} btnText={<><FiLock aria-hidden="true" /> {submitting ? "Creating account..." : "Create private account"}</>} className="flex w-full items-center justify-center gap-2 rounded-full bg-[#171512] py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-200 hover:bg-[#C32929] disabled:opacity-60" />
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
                      <span className="min-w-0 truncate">Sign up with Google</span>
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
                    text="signup_with"
                    containerProps={{
                      className: "h-full! w-full!",
                      style: { width: "100%", height: "100%" },
                    }}
                    onSuccess={async (credentialResponse) => {
                      const credential = credentialResponse?.credential;
                      if (!credential) {
                        setError("Google sign-up did not return a credential. Please try again.");
                        return;
                      }
                      if (submitting) return;
                      setError("");
                      setMessage("");
                      setSubmitting(true);

                      try {
                        await googleLogin(credential);
                        const destination =
                          location.state?.from?.pathname || location.state?.from || "/profile";
                        navigate(destination, { replace: true });
                      } catch (googleError) {
                        setError(
                          getErrorMessage(googleError, "Google sign-up failed. Please try again."),
                        );
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    onError={() => {
                      setError("Google sign-up failed. Please try again.");
                    }}
                  />
                </div>
              </div>
            </div>

            <p className="mt-5 text-center text-xs text-[#756F66]">Already a client? <Link to="/login" className="cursor-pointer font-medium text-[#171512] underline underline-offset-4">Sign in</Link></p>
          </section>
        </div>
      </Container>
    </main>
  );
};

export default Register;
