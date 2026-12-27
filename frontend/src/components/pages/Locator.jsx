import { useEffect, useMemo, useState } from "react";
import { FiArrowUpRight, FiMapPin, FiSearch, FiX } from "react-icons/fi";
import Button from "../Button";
import Container from "../Container";
import Image from "../Image";
import { useShop } from "../../context/ShopContext";
import { getErrorMessage } from "../../services/api";
import { submitAppointment as submitAppointmentRequest } from "../../services/clientServiceApi";
import locatorMap from "../../assets/locator.png";

const Locator = () => {
  const { boutiques = [] } = useShop();
  const [activeRegion, setActiveRegion] = useState("ALL LOCATIONS");
  const [search, setSearch] = useState("");
  const [selectedLocationId, setSelectedLocationId] = useState("");
  const [appointmentLocation, setAppointmentLocation] = useState(null);
  const [appointmentMessage, setAppointmentMessage] = useState("");
  const [appointmentError, setAppointmentError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const filters = useMemo(
    () => [
      "ALL LOCATIONS",
      ...new Set(boutiques.map((location) => location.region).filter(Boolean)),
    ],
    [boutiques],
  );
  const selectedLocation =
    boutiques.find((location) => location.id === selectedLocationId) ||
    boutiques[0] ||
    null;
  const filteredLocations = useMemo(
    () =>
      boutiques.filter((location) => {
        const matchesRegion =
          activeRegion === "ALL LOCATIONS" || location.region === activeRegion;
        const query = search.trim().toLowerCase();
        const matchesSearch =
          !query ||
          `${location.city} ${location.name} ${location.address}`
            .toLowerCase()
            .includes(query);

        return matchesRegion && matchesSearch;
      }),
    [activeRegion, boutiques, search],
  );
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    if (!boutiques.length) {
      setSelectedLocationId("");
      return;
    }

    setSelectedLocationId((current) =>
      boutiques.some((location) => location.id === current)
        ? current
        : boutiques[0].id,
    );
  }, [boutiques]);

  useEffect(() => {
    if (
      activeRegion !== "ALL LOCATIONS" &&
      !boutiques.some((location) => location.region === activeRegion)
    ) {
      setActiveRegion("ALL LOCATIONS");
    }
  }, [activeRegion, boutiques]);

  const openAppointment = (location) => {
    setAppointmentLocation(location);
    setAppointmentMessage("");
    setAppointmentError("");
  };

  const closeAppointment = () => {
    setAppointmentLocation(null);
    setAppointmentMessage("");
    setAppointmentError("");
  };

  const submitAppointment = async (event) => {
    event.preventDefault();
    if (!appointmentLocation || isSubmitting) return;

    const form = event.currentTarget;
    const data = new FormData(form);

    setAppointmentMessage("");
    setAppointmentError("");
    setIsSubmitting(true);

    try {
      const saved = await submitAppointmentRequest({
        boutiqueId: appointmentLocation.id,
        name: String(data.get("name") || "").trim(),
        email: String(data.get("email") || "").trim(),
        date: String(data.get("date") || ""),
      });
      const reference = saved.reference || saved.id;
      setAppointmentMessage(
        `Request ${reference} received. The ${appointmentLocation.city} atelier will be in touch.`,
      );
      form.reset();
    } catch (error) {
      setAppointmentError(
        getErrorMessage(
          error,
          "We could not save your request. Please try again.",
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-w-0 overflow-x-clip bg-white text-[#171512]">
      <header className="border-b border-[#E6E1D8] bg-[#F7F5F2] py-9 sm:py-14">
        <Container>
          <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#C32929]">
            UOMO around the world
          </p>
          <h1 className="mt-1.5 text-3xl font-medium tracking-tight sm:text-4xl">
            Our boutiques
          </h1>
          <p className="mt-3 max-w-lg text-xs leading-relaxed text-[#57524B] sm:text-sm">
            Visit the house for a considered fitting, personal styling, or a
            closer look at the archive.
          </p>
        </Container>
      </header>

      <Container className="py-8 sm:py-12">
        <div className="flex w-full max-w-full gap-2 overflow-x-auto pb-2">
          {filters.map((filter) => (
            <Button
              key={filter}
              btnText={filter}
              aria-pressed={activeRegion === filter}
              onClick={() => setActiveRegion(filter)}
              className={`shrink-0 rounded-full border px-3.5 py-2 text-[9px] font-medium uppercase tracking-[0.12em] transition-colors duration-200 ${
                activeRegion === filter
                  ? "border-[#171512] bg-[#171512] text-white"
                  : "border-[#E4DFD7] text-[#57524B] hover:border-[#171512]"
              }`}
            />
          ))}
        </div>

        <div className="mt-5 grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-7">
          <section className="min-w-0 lg:col-span-7">
            <label className="flex min-w-0 items-center gap-2 border-b border-[#DCD7CF] pb-2 focus-within:border-[#171512]">
              <FiSearch
                aria-hidden="true"
                className="shrink-0 text-[#756F66]"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search city, atelier, or address"
                aria-label="Search boutiques"
                className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-[#9A948B]"
              />
            </label>

            {filteredLocations.length ? (
              <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                {filteredLocations.map((location) => (
                  <article
                    key={location.id}
                    className={`min-w-0 border bg-white p-4 sm:p-5 ${
                      selectedLocation?.id === location.id
                        ? "border-[#171512]"
                        : "border-[#E6E1D8]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[9px] font-medium uppercase tracking-[0.16em] text-[#C32929]">
                          {location.city}
                        </p>
                        <h2 className="mt-1 truncate text-sm font-medium">
                          {location.name}
                        </h2>
                      </div>
                      {location.flagship && (
                        <span className="shrink-0 border border-[#E6E1D8] px-2 py-1 text-[8px] font-medium uppercase tracking-[0.12em]">
                          Flagship
                        </span>
                      )}
                    </div>
                    <p className="mt-3 flex gap-2 text-xs leading-relaxed text-[#57524B]">
                      <FiMapPin
                        aria-hidden="true"
                        className="mt-0.5 shrink-0"
                      />
                      {location.address}
                    </p>
                    <p className="mt-2 text-[11px] text-[#756F66]">
                      {location.hours}
                    </p>
                    <a
                      href={`mailto:${location.email}`}
                      className="mt-1 block break-all text-[11px] text-[#756F66] hover:text-[#171512]"
                    >
                      {location.email}
                    </a>
                    <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-[#E8E4DD] pt-3">
                      <Button
                        btnText="View on map"
                        onClick={() => setSelectedLocationId(location.id)}
                        className="text-[9px] font-semibold uppercase tracking-[0.13em] underline underline-offset-4 hover:text-[#C32929]"
                      />
                      <Button
                        btnText="Book an appointment"
                        onClick={() => openAppointment(location)}
                        className="text-[9px] font-semibold uppercase tracking-[0.13em] text-[#756F66] hover:text-[#C32929]"
                      />
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="mt-6 border border-[#E6E1D8] bg-[#FAF8F5] p-6 text-xs text-[#756F66]">
                {boutiques.length
                  ? "No boutiques match this search."
                  : "The boutique directory is currently being updated. Please check back shortly."}
              </p>
            )}
          </section>

          <aside className="min-w-0 lg:col-span-5">
            <div className="relative min-h-[300px] overflow-hidden border border-[#E6E1D8] bg-[#EFECE6] sm:min-h-[380px]">
              <Image
                imgSrc={locatorMap}
                imgAlt="Map preview for UOMO boutiques"
                className="absolute inset-0 h-full w-full object-cover opacity-60"
                style={{ width: "100%" }}
              />
              {selectedLocation && (
                <>
                  <div className="absolute left-3 top-3 flex items-center gap-2 border border-[#E6E1D8] bg-white/95 px-3 py-2 text-[9px] font-medium uppercase tracking-[0.14em]">
                    <FiMapPin
                      aria-hidden="true"
                      className="text-[#C32929]"
                    />{" "}
                    {selectedLocation.city} · {selectedLocation.name}
                  </div>
                  <div className="absolute bottom-3 left-3 right-3 border border-[#E6E1D8] bg-white p-4 sm:p-5">
                    <p className="text-[9px] font-medium uppercase tracking-[0.16em] text-[#C32929]">
                      Selected destination
                    </p>
                    <h2 className="mt-1 text-sm font-medium">
                      {selectedLocation.name}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[#756F66]">
                      {selectedLocation.address}
                    </p>
                    <a
                      href={`https://maps.google.com/?q=${encodeURIComponent(selectedLocation.coordinates)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 inline-flex items-center gap-1.5 border-b border-[#171512] pb-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] hover:border-[#C32929] hover:text-[#C32929]"
                    >
                      Open directions <FiArrowUpRight />
                    </a>
                  </div>
                </>
              )}
            </div>
          </aside>
        </div>
      </Container>

      {appointmentLocation && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#171512]/50 p-4"
          role="presentation"
          onClick={closeAppointment}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="appointment-title"
            onClick={(event) => event.stopPropagation()}
            className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 sm:p-7"
          >
            <Button
              btnText={<FiX aria-hidden="true" />}
              aria-label="Close appointment form"
              onClick={closeAppointment}
              className="absolute right-4 top-4 p-2 text-[#756F66]"
            />
            <p className="text-[9px] font-medium uppercase tracking-[0.18em] text-[#C32929]">
              Private client service
            </p>
            <h2
              id="appointment-title"
              className="mt-2 pr-8 text-xl font-medium"
            >
              Visit {appointmentLocation.name}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#756F66]">
              Request a personal appointment at our {appointmentLocation.city}{" "}
              boutique.
            </p>
            {appointmentMessage ? (
              <p
                role="status"
                className="mt-5 border border-[#E6E1D8] bg-[#FAF8F5] p-4 text-xs leading-relaxed"
              >
                {appointmentMessage}
              </p>
            ) : (
              <form onSubmit={submitAppointment} className="mt-5 space-y-3">
                <input
                  name="name"
                  required
                  autoComplete="name"
                  placeholder="Your name"
                  className="w-full min-w-0 border border-[#DCD7CF] px-3.5 py-3 text-xs outline-none focus:border-[#171512]"
                />
                <input
                  name="email"
                  required
                  type="email"
                  autoComplete="email"
                  placeholder="Email address"
                  className="w-full min-w-0 border border-[#DCD7CF] px-3.5 py-3 text-xs outline-none focus:border-[#171512]"
                />
                <label className="block text-[9px] uppercase tracking-[0.13em] text-[#756F66]">
                  Preferred date
                  <input
                    name="date"
                    required
                    type="date"
                    min={today}
                    className="mt-1.5 w-full min-w-0 border border-[#DCD7CF] px-3.5 py-3 text-xs normal-case outline-none focus:border-[#171512]"
                  />
                </label>
                {appointmentError && (
                  <p role="alert" className="text-xs text-[#C32929]">
                    {appointmentError}
                  </p>
                )}
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  btnText={
                    isSubmitting ? "Sending request..." : "Request appointment"
                  }
                  className="w-full rounded-full bg-[#171512] py-3 text-[10px] font-semibold uppercase tracking-[0.15em] text-white transition-colors hover:bg-[#C32929] disabled:cursor-not-allowed disabled:opacity-60"
                />
              </form>
            )}
          </section>
        </div>
      )}
    </main>
  );
};

export default Locator;
