// Turns API and network errors into short messages in Portuguese. The API
// answers plain-text English messages (http.Error); the UI never shows them raw.

const byServerMessage = {
  'invalid credentials': 'Usuário ou senha incorretos.',
  'name already taken': 'Esse nome de usuário já está em uso. Escolha outro.',
  'name and password are required': 'Preencha usuário e senha.',
  'already enrolled': 'Você já está matriculado neste curso.',
  'course not found': 'Este curso não existe mais.',
  'lesson not found': 'Esta lição não existe mais.',
  unauthorized: 'Sua sessão expirou. Entre novamente.',
  forbidden: 'Você não tem permissão para fazer isso.',
  'internal server error': 'Algo deu errado no servidor. Tente de novo em instantes.',
  'service unavailable': 'O servidor está iniciando. Tente de novo em alguns segundos.',
  'invalid JSON': 'Não foi possível enviar os dados. Recarregue a página e tente de novo.'
};

export function friendlyError(err, fallback = 'Algo deu errado. Tente novamente.') {
  if (!err) return fallback;
  if (err.status === 0) return 'Sem conexão com o servidor. Verifique sua internet e tente de novo.';
  const message = (err.message || '').trim();
  if (byServerMessage[message]) return byServerMessage[message];
  if (err.status === 403) return byServerMessage.forbidden;
  if (err.status === 404) return 'Não encontrado.';
  if (err.status >= 500) return byServerMessage['internal server error'];
  return message || fallback;
}
