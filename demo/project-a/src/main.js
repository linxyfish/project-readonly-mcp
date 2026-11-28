import { login } from './auth/login.js';

export function handleRequest(request) {
  if (request.path === '/login') return login(request.username);
  return { status: 404, message: '页面不存在' };
}
