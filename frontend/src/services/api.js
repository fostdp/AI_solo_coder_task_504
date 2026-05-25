import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
});

export const userApi = {
  register: (data = {}) => api.post('/users/register', data),
  getProfile: (userId) => api.get(`/users/${userId}`),
  updateNickname: (userId, nickname) => api.put(`/users/${userId}`, { nickname }),
  updateLocation: (userId, latitude, longitude) => api.put(`/users/${userId}/location`, { latitude, longitude }),
  getReviews: (userId) => api.get(`/reviews/user/${userId}`),
};

export const wishApi = {
  getAll: (params = {}) => api.get('/wishes', { params }),
  getById: (id) => api.get(`/wishes/${id}`),
  getRandom: (excludeUserId) => api.get('/wishes/random', { params: { excludeUserId } }),
  getCategories: () => api.get('/wishes/categories'),
  getCategoriesWithStats: () => api.get('/wishes/categories/stats'),
  create: (data) => api.post('/wishes', data),
  match: (id, userId) => api.post(`/wishes/${id}/match`, { user_id: userId }),
  complete: (id, userId, file) => {
    const formData = new FormData();
    formData.append('user_id', userId);
    formData.append('proof', file);
    return api.post(`/wishes/${id}/complete`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  close: (id, userId) => api.post(`/wishes/${id}/close`, { user_id: userId }),
};

export const reviewApi = {
  create: (data) => api.post('/reviews', data),
};

export default api;
