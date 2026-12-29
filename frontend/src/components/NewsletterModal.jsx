import { useEffect, useState } from "react";
import { FiX } from "react-icons/fi";
import Button from "./Button";
import Image from "./Image";
import fallbackNewsletterImage from "../assets/1.png";
import { getErrorMessage } from "../services/api";
import { subscribeNewsletter } from "../services/storeApi";

const DISMISSED_KEY = "uomo_newsletter_dismissed";

const hasDismissedNewsletter = () => {
  try {
    return localStorage.getItem(DISMISSED_KEY) === "true";
  } catch {
    return false;
  }
};

const markNewsletterDismissed = () => {
  try {
    localStorage.setItem(DISMISSED_KEY, "true");
  } catch {
    // Ignore storage access errors.
  }
};

const NewsletterModal = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (hasDismissedNewsletter()) return undefined;

    const timer = window.setTimeout(() => {
      if (!hasDismissedNewsletter()) setIsOpen(true);
    }, 2000);

    return () => window.clearTimeout(timer);
  }, []);

  if (!isOpen) return null;

  const close = () => {
    markNewsletterDismissed();
    setIsOpen(false);
  };

  const subscribe = async (event) => {
    event.preventDefault();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedEmail || isSubmitting) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setMessage("");
      setError("Enter a valid email address.");
      return;
    }

    setIsSubmitting(true);
    setMessage("");
    setError("");

    try {
      const response = await subscribeNewsletter(trimmedEmail);
      markNewsletterDismissed();
      setMessage(response?.message || "Thank you for subscribing!");
      setEmail("");
    } catch (requestError) {
      setError(
        getErrorMessage(
          requestError,
          "Your subscription could not be saved. Please try again.",
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 transition-all duration-300">
      <div className="relative flex max-h-[90vh] w-full max-w-[900px] flex-col overflow-y-auto bg-white shadow-2xl md:flex-row md:gap-x-4 lg:h-[450px] lg:max-h-none lg:gap-x-10">
        <Button
          btnText={<FiX aria-hidden="true" className="h-6 w-6" />}
          onClick={close}
          aria-label="Dismiss newsletter signup"
          className="absolute right-4 top-4 z-10 text-gray-500 transition-colors hover:text-black"
        />
        <div className="relative min-h-[220px] w-full overflow-hidden sm:min-h-[280px] lg:min-h-0 lg:w-[450px]">
          <Image
            imgSrc="https://images.unsplash.com/photo-1580303153022-9065e6c03f22?auto=format&fit=crop&w=1600&q=80"
            fallbackSrc={fallbackNewsletterImage}
            className="absolute inset-0 h-full w-full object-cover"
            imgAlt="UOMO editorial collection"
            priority
            loading="eager"
          />
        </div>
        <div className="flex w-full min-w-0 flex-col justify-center bg-white p-4 sm:p-6 md:flex-1 lg:w-[370px] lg:flex-none lg:p-4">
          <h2 className="mb-4 pr-8 font-sans text-[20px] font-medium text-[#222222] md:text-[26px]">
            Sign Up to Our Newsletter
          </h2>
          <p className="mb-6 font-sans text-sm text-[#222222] md:mb-10">
            Be the first to get the latest news about trends, promotions, and
            much more!
          </p>
          <form
            onSubmit={subscribe}
            className="flex min-w-0 border border-gray-200 p-2"
          >
            <input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Your email address"
              aria-label="Email address"
              autoComplete="email"
              disabled={isSubmitting}
              className="min-w-0 flex-1 bg-transparent px-3 text-sm placeholder-gray-400 focus:outline-none disabled:opacity-60"
            />
            <Button
              type="submit"
              disabled={isSubmitting}
              btnText={isSubmitting ? "JOINING..." : "JOIN"}
              className="shrink-0 px-4 text-sm font-bold tracking-widest text-black transition hover:text-gray-600 disabled:cursor-not-allowed disabled:opacity-50"
            />
          </form>
          {message && (
            <p className="mt-3 font-sans text-sm text-[#222222]" role="status">
              {message}
            </p>
          )}
          {error && (
            <p className="mt-3 font-sans text-sm text-[#C32929]" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default NewsletterModal;
