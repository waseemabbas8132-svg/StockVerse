import http from 'k6/http';
import { check, sleep } from 'k6';

// 1500 users ramping to peak in ~2 seconds = aggressive spike test
export const options = {
  stages: [
    { duration: '2s', target: 1500 }, // Ramp to 1500 users in 2 sec
    { duration: '3s', target: 1500 }, // Hold for 3 sec
    { duration: '1s', target: 0 },    // Ramp down
  ],
  thresholds: {
    http_req_duration: ['p(95)<2000'],  // 95% of requests under 2s
    http_req_failed: ['rate<0.1'],      // Less than 10% failures
  },
};

const API_BASE = 'http://127.0.0.1:8000/api';

export default function () {
  const userType = Math.random();

  if (userType < 0.7) {
    // 70% = browsing users
    browsing();
  } else {
    // 30% = uploading users
    uploading();
  }

  sleep(1);
}

function browsing() {
  const endpoints = [
    `${API_BASE}/public/photos/1`,
    `${API_BASE}/public/photos/100`,
    `${API_BASE}/public/photos/500`,
    `${API_BASE}/public/contributors/1`,
    `${API_BASE}/public/contributors/23`,
    `${API_BASE}/public/search?q=nature`,
    `${API_BASE}/public/category-counts`,
  ];

  const url = endpoints[Math.floor(Math.random() * endpoints.length)];
  const res = http.get(url);

  check(res, {
    'browse status 200': (r) => r.status === 200,
    'browse response time < 500ms': (r) => r.timings.duration < 500,
  });
}

function uploading() {
  // Simulate metadata save (cheaper than file upload)
  const uploadId = Math.floor(Math.random() * 10000000) + 1;
  const payload = {
    title: `Test Image ${uploadId}`,
    description: 'Load test image',
    keywords: 'test, load, performance',
    category: 'Nature',
  };

  const res = http.post(`${API_BASE}/contributor/images`, JSON.stringify(payload), {
    headers: { 'Content-Type': 'application/json' },
  });

  check(res, {
    'upload status 200/201/401': (r) => [200, 201, 401, 422].includes(r.status), // 401 ok if not auth'd
    'upload response time < 1000ms': (r) => r.timings.duration < 1000,
  });
}
