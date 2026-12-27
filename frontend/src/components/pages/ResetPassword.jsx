import React, { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FiCheckCircle, FiEye, FiEyeOff, FiLock } from "react-icons/fi";
import Button from "../Button";
import Container from "../Container";
import { getErrorMessage } from "../../services/api";
import { resetPasswordRequest } from "../../services/authApi";

const ResetPassword = () => {
  const { token } = useParams();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const newPassword = String(values.get("newPassword") || "");
    const confirmPassword = String(values.get("confirmPassword") || "");
    setMessage("");
    setError("");

    if (!token) {
      setError("This password reset link is invalid or incomplete.");
      return;
    }
    if (newPassword.length < 8) {
      setError("Choose a new password with at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The new passwords do not match.");
      return;
    }

    setSubmitting(true);

    try {
      const response = await resetPasswordRequest(token, newPassword, confirmPassword);
      form.reset();
      setMessage(response?.message || "Password updated successfully. You can now sign in.");
    } catch (resetError) {
      setError(getErrorMessage(resetError, "This password reset link is invalid or has expired."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-[82vh] min-w-0 overflow-x-clip bg-[#F8F9FA] py-8 sm:py-12">
      <Container>
        <section className="mx-auto min-w-0 max-w-xl rounded-2xl border border-[#EAEAEA] bg-white p-5 sm:p-8 lg:p-10">
          <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#C32929]">Account security</p>
          <h1 className="mt-1.5 text-2xl font-medium tracking-tight sm:text-3xl">Choose a new password</h1>
          <p className="mt-2 text-xs leading-relaxed text-[#756F66]">Use at least 8 characters with both letters and numbers.</p>

          {error && <p role="alert" className="mt-5 border border-[#E8C9C9] bg-[#FFF8F7] px-3.5 py-3 text-xs leading-relaxed text-[#9F1D2B]">{error}</p>}
          {message && (
            <p role="status" className="mt-5 flex items-start gap-2 border border-[#DCD7CF] bg-[#F7F5F2] px-3.5 py-3 text-xs leading-relaxed text-[#171512]">
              <FiCheckCircle aria-hidden="true" className="mt-0.5 shrink-0" />
              <span>{message}</span>
            </p>
          )}

          <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="block text-[10px] font-medium uppercase tracking-[0.14em] text-[#57524B]">
              New password
              <span className="mt-1.5 flex min-w-0 items-center border border-[#DCD7CF] pr-2 focus-within:border-[#171512]">
                <input type={showPassword ? "text" : "password"} name="newPassword" required minLength={8} autoComplete="new-password" placeholder="At least 8 characters" className="w-full min-w-0 bg-transparent px-3.5 py-3.5 text-xs normal-case outline-none" />
                <Button btnText={showPassword ? <FiEyeOff aria-hidden="true" /> : <FiEye aria-hidden="true" />} aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((visible) => !visible)} className="shrink-0 p-2 text-[#756F66]" />
              </span>
            </label>
            <label className="block text-[10px] font-medium uppercase tracking-[0.14em] text-[#57524B]">
              Confirm new password
              <span className="mt-1.5 flex min-w-0 items-center border border-[#DCD7CF] pr-2 focus-within:border-[#171512]">
                <input type={showConfirmation ? "text" : "password"} name="confirmPassword" required minLength={8} autoComplete="new-password" placeholder="Repeat your new password" className="w-full min-w-0 bg-transparent px-3.5 py-3.5 text-xs normal-case outline-none" />
                <Button btnText={showConfirmation ? <FiEyeOff aria-hidden="true" /> : <FiEye aria-hidden="true" />} aria-label={showConfirmation ? "Hide confirmation password" : "Show confirmation password"} onClick={() => setShowConfirmation((visible) => !visible)} className="shrink-0 p-2 text-[#756F66]" />
              </span>
            </label>
            <Button type="submit" disabled={submitting} btnText={<><FiLock aria-hidden="true" /> {submitting ? "Updating..." : "Update password"}</>} className="flex w-full items-center justify-center gap-2 rounded-full bg-[#171512] py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-200 hover:bg-[#C32929] disabled:opacity-60" />
          </form>

          <div className="mt-6 border-t border-[#EAEAEA] pt-5 text-xs text-[#756F66]">
            <Link to="/login" className="cursor-pointer font-medium text-[#171512] underline underline-offset-4">Back to sign in</Link>
          </div>
        </section>
      </Container>
    </main>
  );
};

export default ResetPassword;
