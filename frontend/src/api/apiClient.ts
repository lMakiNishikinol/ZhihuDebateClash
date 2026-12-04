import axios from 'axios'
import { apiBaseUrl } from '@/config/env'

export const apiClient = axios.create({
  baseURL: apiBaseUrl,
  timeout: 30_000,
  withCredentials: true,
})
