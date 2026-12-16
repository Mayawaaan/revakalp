import { apiFetch } from "../../hooks/useApiHelper";

export const createPaymentSlice = (set) => ({
  paymentLoading: false,
  paymentError: null,

  cancelPendingPayment: async ({ internalOrderId, gatewayOrderId }) => {
    try {
      set({ paymentLoading: true, paymentError: null });

      return await apiFetch("/api/payment/cancel-order", {
        method: "POST",
        body: JSON.stringify({ internalOrderId, gatewayOrderId }),
      });
    } catch (error) {
      set({ paymentError: error.message });
      throw error;
    } finally {
      set({ paymentLoading: false });
    }
  },

  createQrPayment: async ({
    shippingAddress,
    paymentMethod = "upi_qr",
    notes = "",
    guardFields = {},
  }) => {
    try {
      set({ paymentLoading: true, paymentError: null });

      return await apiFetch("/api/payment/create-qr", {
        method: "POST",
        body: JSON.stringify({ shippingAddress, paymentMethod, notes, ...guardFields }),
      });
    } catch (error) {
      set({ paymentError: error.message });
      throw error;
    } finally {
      set({ paymentLoading: false });
    }
  },

  checkQrPaymentStatus: async (internalOrderId) => {
    return await apiFetch(`/api/payment/qr-status/${internalOrderId}`);
  },

  submitUpiUtr: async ({ internalOrderId, utrNumber }) => {
    try {
      set({ paymentLoading: true, paymentError: null });

      return await apiFetch("/api/payment/submit-utr", {
        method: "POST",
        body: JSON.stringify({ internalOrderId, utrNumber }),
      });
    } catch (error) {
      set({ paymentError: error.message });
      throw error;
    } finally {
      set({ paymentLoading: false });
    }
  },
});
