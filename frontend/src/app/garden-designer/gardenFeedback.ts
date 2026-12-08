/** Share replaceable edit feedback and persistent save-progress notifications. */

import { notifications } from "@mantine/notifications";

// Replaces the previous editing message with the latest feedback.
export function notify(message: string, color = "blue") {
  notifications.hide("garden-feedback");
  notifications.show({ id: "garden-feedback", message, color });
}

/** Show a persistent progress notification for the current garden save. */
export function savingFeedback() {
  notifications.hide("garden-save");
  notifications.show({
    id: "garden-save",
    message: "Saving...",
    loading: true,
    autoClose: false,
    withCloseButton: false,
  });
}

/** Replace save progress with success or a persistent retryable error. */
export function savedFeedback(error?: string) {
  notifications.update({
    id: "garden-save",
    message: error ?? "Garden saved.",
    color: error ? "red" : "green",
    loading: false,
    autoClose: error ? false : 5000,
    withCloseButton: true,
  });
}
