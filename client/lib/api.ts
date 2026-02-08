import axios from "axios";

const api = axios.create({
  // Your Express server runs on 5000 and routes are prefixed with /api
  baseURL: process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api",
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

// Optional: helpful debug logs (keep for now, remove later)
api.interceptors.response.use(
  (res) => res,
  (error) => {
    console.error(
      "API ERROR:",
      error?.response?.status,
      error?.response?.data || error?.message
    );
    return Promise.reject(error);
  }
);

export default api;
