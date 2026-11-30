import { useState } from 'react';
import { login, register } from '../api';
import { friendlyError } from '../errors';

const fieldClass =
  'w-full bg-gray-950 border rounded-xl px-4 py-3 text-sm focus:outline-none transition-colors';
const labelClass = 'block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2';

function Spinner() {
  return <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />;
}

// Login / sign-up screen. Calls onLogin(token, { isNew }) after a successful
// login; a new account is logged in right away.
export default function AuthForm({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState('login'); // 'login' or 'register'
  const [error, setError] = useState('');
  const [errorKey, setErrorKey] = useState(0); // remounts the banner to replay the shake
  const [loading, setLoading] = useState(false);
  const isLogin = mode === 'login';

  const fail = (message) => {
    setError(message);
    setErrorKey((k) => k + 1);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const name = username.trim();
    if (!name || !password) {
      fail('Preencha usuário e senha.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      if (!isLogin) await register(name, password);
      const { token } = await login(name, password);
      onLogin(token, { isNew: !isLogin });
    } catch (err) {
      fail(friendlyError(err, isLogin ? 'Não foi possível entrar.' : 'Não foi possível criar a conta.'));
      setLoading(false);
    }
  };

  const switchMode = () => {
    setMode(isLogin ? 'register' : 'login');
    setError('');
  };

  const onType = (setter) => (e) => {
    setter(e.target.value);
    if (error) setError('');
  };

  const borderClass = error ? 'border-red-800 focus:border-red-500' : 'border-gray-800 focus:border-emerald-500';

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 flex flex-col font-sans items-center justify-center p-6">
      <div className="animate-slide-up max-w-md w-full bg-gray-900 border border-gray-800 rounded-2xl p-8 shadow-2xl">
        <div className="flex flex-col items-center mb-8">
          <span className="text-4xl font-black bg-gradient-to-r from-green-400 to-emerald-500 bg-clip-text text-transparent mb-2">
            Duolabs
          </span>
          <p className="text-gray-400 text-sm text-center">
            {isLogin ? 'Faça login para acessar os laboratórios.' : 'Crie sua conta para começar a aprender.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div>
            <label className={labelClass} htmlFor="auth-user">Usuário</label>
            <input
              id="auth-user"
              type="text"
              autoComplete="username"
              autoFocus
              value={username}
              onChange={onType(setUsername)}
              className={`${fieldClass} ${borderClass}`}
              placeholder="Seu usuário"
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="auth-pass">Senha</label>
            <input
              id="auth-pass"
              type="password"
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              value={password}
              onChange={onType(setPassword)}
              className={`${fieldClass} ${borderClass}`}
              placeholder="••••••••"
            />
          </div>

          {error && (
            <div
              key={errorKey}
              role="alert"
              className="animate-shake flex items-start gap-3 bg-red-950/40 border border-red-900/60 text-red-300 rounded-xl px-4 py-3 text-sm"
            >
              <span className="shrink-0 w-5 h-5 rounded-full bg-red-500 text-white flex items-center justify-center text-xs font-black">!</span>
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-70 disabled:cursor-wait text-white font-bold py-3 rounded-xl text-sm transition-all transform hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-emerald-900/20"
          >
            {loading && <Spinner />}
            {loading ? (isLogin ? 'Entrando...' : 'Criando conta...') : isLogin ? 'Entrar Agora' : 'Criar Conta'}
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-gray-800 text-center">
          <button
            type="button"
            onClick={switchMode}
            className="text-xs text-emerald-400 hover:text-emerald-300 font-medium transition-colors"
          >
            {isLogin ? 'Não tem uma conta? Cadastre-se' : 'Já possui uma conta? Acesse aqui'}
          </button>
        </div>
      </div>
    </div>
  );
}
