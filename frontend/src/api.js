import axios from 'axios';

const API_BASE = 'http://localhost:5000/api';

export const api = {
  getWishes: (params) => axios.get(`${API_BASE}/wishes`, { params }),
  getWish: (id) => axios.get(`${API_BASE}/wishes/${id}`),
  createWish: (data) => axios.post(`${API_BASE}/wishes`, data),
  getCategories: () => axios.get(`${API_BASE}/categories`),
  getRandomWish: (params) => axios.get(`${API_BASE}/wishes/random/match`, { params }),
  claimWish: (id, data) => axios.put(`${API_BASE}/wishes/${id}/claim`, data),
  completeWish: (id, formData) => axios.put(`${API_BASE}/wishes/${id}/complete`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  addReview: (id, data) => axios.post(`${API_BASE}/wishes/${id}/review`, data),
  autoReview: (id) => axios.post(`${API_BASE}/wishes/${id}/auto-review`),
  getReviews: (id) => axios.get(`${API_BASE}/wishes/${id}/reviews`),
  getStats: () => axios.get(`${API_BASE}/stats`)
};
