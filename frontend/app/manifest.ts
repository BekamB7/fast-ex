import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Fast-Ex — Exam Platform',
    short_name: 'Fast-Ex',
    description: 'Secure online exams for organizations and students.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f8fafc',
    theme_color: '#4f46e5',
    orientation: 'portrait',
    icons: [
      { src: '/icon/icon-192x192.jpg', sizes: '192x192', type: 'image/jpeg' },
      { src: '/icon/icon-512x512.jpg', sizes: '512x512', type: 'image/jpeg' },
    ],
  }
}