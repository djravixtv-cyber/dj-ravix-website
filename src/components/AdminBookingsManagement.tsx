import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getAdminBookings,
  getAdminWebsiteBookings,
  updateAdminBookingStatus,
  updateAdminWebsiteBookingStatus,
  type AdminBooking,
  type AdminBookingStatus,
} from "../lib/djangoAuth";
import "./AdminBookingsManagement.css";

interface WebsiteBooking {
  id: number;
  name: string | null;
  email: string | null;
  phone: string | null;
  eventType: string | null;
  eventDate: string | null;
  location: string | null;
  details: string | null;
  createdAt: string | null;
  status: AdminBookingStatus;
}

interface BookingEntry {
  key: string;
  source: "Website" | "Android App";
  backendId: number | null;
  name: string;
  email: string | null;
  phone: string;
  eventType: string;
  eventDate: string;
  location: string;
  details: string | null;
  status: AdminBookingStatus | null;
  createdAt: string | null;
}

interface AdminBookingsManagementProps {
  onWebsiteCountChange: (count: number | null) => void;
}

const BOOKING_STATUSES: AdminBookingStatus[] = [
  "pending",
  "confirmed",
  "cancelled",
  "completed",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function optionalString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function isBookingStatus(value: unknown): value is AdminBookingStatus {
  return (
    value === "pending" ||
    value === "confirmed" ||
    value === "cancelled" ||
    value === "completed"
  );
}

function parseWebsiteBookings(value: unknown): WebsiteBooking[] {
  if (!Array.isArray(value)) {
    throw new Error("The API returned an invalid website bookings list.");
  }

  return value.map((value) => {
    if (
      !isRecord(value) ||
      typeof value.id !== "number" ||
      !Number.isSafeInteger(value.id) ||
      value.id <= 0 ||
      !isBookingStatus(value.status)
    ) {
      throw new Error("The API returned a website booking with invalid data.");
    }

    const message = optionalString(value.message);
    const messageLines = message?.split(/\r?\n/) ?? [];
    let location: string | null = null;
    let eventDate: string | null = null;

    const detailLines = messageLines.filter((line) => {
      const locationMatch = line.match(/^[ \t]*Location:[ \t]*(.*)$/);
      if (locationMatch) {
        location = optionalString(locationMatch[1]);
        return false;
      }

      const dateMatch = line.match(/^[ \t]*Date:[ \t]*(.*)$/);
      if (dateMatch) {
        eventDate = optionalString(dateMatch[1]);
        return false;
      }

      return true;
    });

    return {
      id: value.id,
      name: optionalString(value.name),
      email: optionalString(value.email),
      phone: optionalString(value.phone),
      eventType: optionalString(value.event_type),
      eventDate,
      location,
      details: optionalString(detailLines.join("\n")),
      createdAt: optionalString(value.created_at),
      status: value.status,
    };
  });
}

function toWebsiteEntry(booking: WebsiteBooking): BookingEntry {
  return {
    key: `website-${booking.id}`,
    source: "Website",
    backendId: booking.id,
    name: booking.name ?? "Name unavailable",
    email: booking.email,
    phone: booking.phone ?? "Phone unavailable",
    eventType: booking.eventType ?? "Event type unavailable",
    eventDate: booking.eventDate ?? "Not provided",
    location: booking.location ?? "Not provided",
    details: booking.details,
    status: booking.status,
    createdAt: booking.createdAt,
  };
}

function toAndroidEntry(booking: AdminBooking): BookingEntry {
  return {
    key: `android-${booking.id}`,
    source: "Android App",
    backendId: booking.id,
    name: booking.name,
    email: null,
    phone: booking.phone,
    eventType: booking.event_type,
    eventDate: booking.event_date,
    location: booking.location,
    details: booking.details,
    status: booking.status,
    createdAt: booking.created_at,
  };
}

function formatCreatedAt(value: string | null): string {
  if (!value) {
    return "Not available";
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function statusLabel(status: AdminBookingStatus | null): string {
  return status ?? "Not tracked";
}

function formatKenyanWhatsAppPhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (!digits) {
    return null;
  }

  let formatted = digits;
  if (digits.startsWith("0") && digits.length >= 2) {
    formatted = `254${digits.slice(1)}`;
  } else if (digits.startsWith("7") || digits.startsWith("1")) {
    formatted = `254${digits}`;
  } else if (digits.startsWith("254")) {
    formatted = digits;
  }

  return formatted.length >= 9 ? formatted : null;
}

function buildWhatsAppBookingUrl(booking: BookingEntry): string | null {
  const phone = formatKenyanWhatsAppPhone(booking.phone);
  if (!phone) {
    return null;
  }

  const message =
    `Hello ${booking.name}, this is DJ RAVIX regarding your booking.\n\n` +
    `Event: ${booking.eventType}\n` +
    `Date: ${booking.eventDate}\n` +
    `Location: ${booking.location}\n\n` +
    `Thank you for choosing DJ RAVIX!`;

  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export default function AdminBookingsManagement({
  onWebsiteCountChange,
}: AdminBookingsManagementProps) {
  const [websiteBookings, setWebsiteBookings] = useState<WebsiteBooking[]>([]);
  const [androidBookings, setAndroidBookings] = useState<AdminBooking[]>([]);
  const [websiteLoading, setWebsiteLoading] = useState(true);
  const [androidLoading, setAndroidLoading] = useState(true);
  const [websiteError, setWebsiteError] = useState<string | null>(null);
  const [androidError, setAndroidError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedBooking, setSelectedBooking] = useState<BookingEntry | null>(
    null,
  );
  const [statusDraft, setStatusDraft] =
    useState<AdminBookingStatus>("pending");
  const [isSavingStatus, setIsSavingStatus] = useState(false);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refreshWebsiteBookings = useCallback(async () => {
    setWebsiteLoading(true);
    setWebsiteError(null);
    try {
      const bookings = parseWebsiteBookings(await getAdminWebsiteBookings());
      setWebsiteBookings(bookings);
      onWebsiteCountChange(bookings.length);
    } catch (error) {
      setWebsiteError(
        error instanceof Error ? error.message : "Could not load website bookings.",
      );
      onWebsiteCountChange(null);
    } finally {
      setWebsiteLoading(false);
    }
  }, [onWebsiteCountChange]);

  const refreshAndroidBookings = useCallback(async () => {
    setAndroidLoading(true);
    setAndroidError(null);
    try {
      setAndroidBookings(await getAdminBookings());
    } catch (error) {
      setAndroidError(
        error instanceof Error ? error.message : "Could not load Android bookings.",
      );
    } finally {
      setAndroidLoading(false);
    }
  }, []);

  const refreshAllBookings = useCallback(async () => {
    await Promise.all([refreshWebsiteBookings(), refreshAndroidBookings()]);
  }, [refreshAndroidBookings, refreshWebsiteBookings]);

  useEffect(() => {
    void Promise.resolve().then(refreshAllBookings);
  }, [refreshAllBookings]);

  const entries = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return [...websiteBookings.map(toWebsiteEntry), ...androidBookings.map(toAndroidEntry)]
      .filter((booking) => {
        if (statusFilter === "no-status" && booking.status !== null) {
          return false;
        }
        if (
          statusFilter !== "all" &&
          statusFilter !== "no-status" &&
          booking.status !== statusFilter
        ) {
          return false;
        }
        if (!query) {
          return true;
        }
        return [
          booking.source,
          booking.name,
          booking.email ?? "",
          booking.phone,
          booking.eventType,
          booking.eventDate,
          booking.location,
          booking.details ?? "",
          statusLabel(booking.status),
        ]
          .join(" ")
          .toLocaleLowerCase()
          .includes(query);
      })
      .sort((left, right) => {
        const leftTime = left.createdAt ? Date.parse(left.createdAt) : 0;
        const rightTime = right.createdAt ? Date.parse(right.createdAt) : 0;
        return rightTime - leftTime;
      });
  }, [androidBookings, search, statusFilter, websiteBookings]);

  function openBookingDetails(booking: BookingEntry) {
    setSelectedBooking(booking);
    setStatusDraft(booking.status ?? "pending");
    setOperationError(null);
    setNotice(null);
  }

  async function saveBookingStatus() {
    if (!selectedBooking || selectedBooking.backendId === null) {
      return;
    }

    const booking = selectedBooking;

    const backendId = booking.backendId;

if (backendId === null) {
  return;
}

    setIsSavingStatus(true);
    setOperationError(null);
    setNotice(null);

    try {
      if (booking.source === "Website") {
        const updatedStatus = await updateAdminWebsiteBookingStatus(
  backendId,
  statusDraft,
);

        setWebsiteBookings((current) =>
          current.map((item) =>
            item.id === booking.backendId
              ? { ...item, status: updatedStatus }
              : item,
          ),
        );

        setNotice("Website booking status updated.");
        await refreshWebsiteBookings();
      } else {
        const updatedStatus = await updateAdminBookingStatus(
   backendId,
  statusDraft,
);

        setAndroidBookings((current) =>
          current.map((item) =>
            item.id === booking.backendId
              ? { ...item, status: updatedStatus }
              : item,
          ),
        );

        setNotice("Android booking status updated.");
        await refreshAndroidBookings();
      }

      setSelectedBooking((current) =>
        current?.key === booking.key
          ? { ...current, status: statusDraft }
          : current,
      );
    } catch (error) {
      setOperationError(
        error instanceof Error ? error.message : "Could not update booking status.",
      );
    } finally {
      setIsSavingStatus(false);
    }
  }
  const isLoading = websiteLoading || androidLoading;

  return (
    <section
      className="booking-management"
      aria-labelledby="booking-management-title"
    >
      <div className="booking-management__heading">
        <div>
          <h2 id="booking-management-title">Bookings Management</h2>
          <p>Website requests and Android app bookings are shown separately.</p>
        </div>
        <button
          type="button"
          className="booking-management__button"
          onClick={() => void refreshAllBookings()}
          disabled={isLoading || isSavingStatus}
        >
          Refresh
        </button>
      </div>

      {notice && (
        <p className="booking-management__notice" role="status">
          {notice}
        </p>
      )}
      {operationError && (
        <p className="booking-management__error" role="alert">
          {operationError}
        </p>
      )}

      <div className="booking-management__source-status">
        {websiteLoading && <span role="status">Loading website bookings…</span>}
        {androidLoading && <span role="status">Loading Android bookings…</span>}
        {websiteError && (
          <div className="booking-management__error" role="alert">
            <span>Website bookings: {websiteError}</span>
            <button
              type="button"
              className="booking-management__button"
              onClick={() => void refreshWebsiteBookings()}
              disabled={websiteLoading}
            >
              Retry
            </button>
          </div>
        )}
        {androidError && (
          <div className="booking-management__error" role="alert">
            <span>Android bookings: {androidError}</span>
            <button
              type="button"
              className="booking-management__button"
              onClick={() => void refreshAndroidBookings()}
              disabled={androidLoading}
            >
              Retry
            </button>
          </div>
        )}
      </div>

      <div className="booking-management__filters">
        <label>
          Search bookings
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Name, source, event, phone…"
          />
        </label>
        <label>
          Status
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="all">All statuses</option>
            {BOOKING_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
            <option value="no-status">Not tracked</option>
          </select>
        </label>
      </div>

      <div className="booking-management__table-wrap">
        <table className="booking-management__table">
          <thead>
            <tr>
              <th scope="col">Source</th>
              <th scope="col">Customer</th>
              <th scope="col">Event</th>
              <th scope="col">Event date</th>
              <th scope="col">Location</th>
              <th scope="col">Budget</th>
              <th scope="col">Status</th>
              <th scope="col">Created</th>
              <th scope="col">Details</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((booking) => (
              <tr key={booking.key}>
                <td data-label="Source">
                  <span
                    className={`booking-management__source booking-management__source--${booking.source === "Website" ? "website" : "android"}`}
                  >
                    {booking.source}
                  </span>
                </td>
                <td data-label="Customer">
                  <strong>{booking.name}</strong>
                  {booking.email && <span>{booking.email}</span>}
                  {booking.phone && <span>{booking.phone}</span>}
                </td>
                <td data-label="Event">{booking.eventType}</td>
                <td data-label="Event date">{booking.eventDate}</td>
                <td data-label="Location">{booking.location}</td>
                <td data-label="Budget">Not collected</td>
                <td data-label="Status">{statusLabel(booking.status)}</td>
                <td data-label="Created">
                  {formatCreatedAt(booking.createdAt)}
                </td>
                <td data-label="Details">
                  <button
                    type="button"
                    className="booking-management__button"
                    onClick={() => openBookingDetails(booking)}
                  >
                    View
                  </button>
                </td>
              </tr>
            ))}
            {!isLoading && entries.length === 0 && (
              <tr>
                <td colSpan={9} className="booking-management__empty">
                  {websiteError && androidError
                    ? "Bookings could not be loaded from either source."
                    : "No bookings match the current search and status filter."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {selectedBooking && (
        <div
          className="booking-details__backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedBooking(null);
            }
          }}
        >
          <section
            className="booking-details"
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-details-title"
          >
            <div className="booking-details__heading">
              <h3 id="booking-details-title">Booking details</h3>
              <button
                type="button"
                className="booking-management__button"
                onClick={() => setSelectedBooking(null)}
                aria-label="Close booking details"
              >
                Close
              </button>
            </div>
            <dl className="booking-details__grid">
              <dt>Source</dt>
              <dd>{selectedBooking.source}</dd>
              <dt>Customer</dt>
              <dd>{selectedBooking.name}</dd>
              <dt>Email</dt>
              <dd>
                {selectedBooking.email ??
                  "Not provided by this booking source"}
              </dd>
              <dt>Phone</dt>
              <dd>{selectedBooking.phone}</dd>
              <dt>Event type</dt>
              <dd>{selectedBooking.eventType}</dd>
              <dt>Event date</dt>
              <dd>{selectedBooking.eventDate}</dd>
              <dt>Location</dt>
              <dd>{selectedBooking.location}</dd>
              <dt>Budget</dt>
              <dd>Not collected by either current booking source</dd>
              <dt>Status</dt>
              <dd>{statusLabel(selectedBooking.status)}</dd>
              <dt>Created</dt>
              <dd>{formatCreatedAt(selectedBooking.createdAt)}</dd>
            </dl>
            <div className="booking-details__description">
              <h4>Additional details</h4>
              <p>{selectedBooking.details ?? "No additional details provided."}</p>
            </div>

          {selectedBooking.source === "Android App" && (() => {
           const whatsAppUrl = buildWhatsAppBookingUrl(selectedBooking);
            return (
             <div className="booking-details__contact">
              {whatsAppUrl ? (
              <a
               href={whatsAppUrl}
               target="_blank"
               rel="noopener noreferrer"
               className="booking-management__button booking-management__button--whatsapp"
               >
                Contact on WhatsApp
               </a>
              ) : (
             <button
             type="button"
             className="booking-management__button"
             disabled
             title="This booking has no valid phone number for WhatsApp."
            >
            Contact on WhatsApp (Invalid phone)
          </button>
         )}
      </div>
    );
  })()}

  <div className="booking-details__status-edit">
    <label>
      Update status
       <select
        value={statusDraft}
         onChange={(event) => {
          const status = BOOKING_STATUSES.find(
           (candidate) => candidate === event.target.value,
          );
          if (status) {
           setStatusDraft(status);
          }
         }}
       disabled={isSavingStatus}
      >
       {BOOKING_STATUSES.map((status) => (
         <option key={status} value={status}>
           {status.charAt(0).toUpperCase() + status.slice(1)}
         </option>
        ))}
      </select>
    </label>
   <button
     type="button"
     className="booking-management__button booking-management__button--primary"
     onClick={() => void saveBookingStatus()}
     disabled={
       isSavingStatus || statusDraft === selectedBooking.status
     }
   >
     {isSavingStatus ? "Saving…" : "Save status"}
    </button>
  </div>
     </section>
       </div>
      )}
    </section>
  );
}
