'use client';

import { useState, useEffect, FormEvent } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Mail,
  Lock,
  ArrowRight,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
} from 'lucide-react';

const STORAGE_CREDENCIAIS_KEY = '@gtsconect:credenciais_salvas';
const STORAGE_FUNCIONARIOS_KEY = '@gtsconect:funcionarios_v1';
const BLOQUEIO_REDIRECT_KEY = '@gtsconect:skip_auto_redirect';

function pareceJwtValido(token: string | null): boolean {
  if (!token) return false;
  const limpo = token.trim();
  if (!limpo || limpo === 'null' || limpo === 'undefined') return false;
  return limpo.split('.').length === 3;
}

export default function Login() {
  const [email, setEmail] = useState<string>('');
  const [senha, setSenha] = useState<string>('');
  const [lembrarDispositivo, setLembrarDispositivo] = useState<boolean>(true);
  const [mostrarSenha, setMostrarSenha] = useState<boolean>(false);
  const [erro, setErro] = useState<string>('');
  const [carregando, setCarregando] = useState<boolean>(false);
  const [verificandoSessao, setVerificandoSessao] = useState<boolean>(true);

  const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

  useEffect(() => {
    let ativo = true;

    const verificarSessao = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const forcouLogout = params.get('logout') === '1';
        const skipAuto = sessionStorage.getItem(BLOQUEIO_REDIRECT_KEY) === '1';

        if (forcouLogout || skipAuto) {
          localStorage.removeItem('token');
          sessionStorage.removeItem(BLOQUEIO_REDIRECT_KEY);
          if (params.get('motivo') === 'sessao_expirada' && ativo) {
            setErro('Sua sessão expirou ou é inválida. Faça login novamente.');
          }
        } else {
          const tokenExistente = localStorage.getItem('token');
          if (pareceJwtValido(tokenExistente)) {
            // Confirma o token no backend antes de redirecionar para evitar loop com /dashboard
            const check = await fetch(`${apiUrl}/api/projetos`, {
              method: 'GET',
              headers: {
                Authorization: `Bearer ${tokenExistente}`,
                'Cache-Control': 'no-store',
              },
            });

            if (check.ok) {
              window.location.replace('/dashboard');
              return;
            }

            if (check.status === 401 || check.status === 403) {
              localStorage.removeItem('token');
            }
          } else if (tokenExistente) {
            localStorage.removeItem('token');
          }
        }

        const salvasRaw = localStorage.getItem(STORAGE_CREDENCIAIS_KEY);
        if (salvasRaw && ativo) {
          const salvas = JSON.parse(salvasRaw);
          if (salvas?.email) setEmail(salvas.email);
          if (salvas?.senha) setSenha(salvas.senha);
          setLembrarDispositivo(true);
        }
      } catch {
        // ignora erro de leitura ou rede na checagem inicial
      } finally {
        if (ativo) setVerificandoSessao(false);
      }
    };

    verificarSessao();
    return () => {
      ativo = false;
    };
  }, [apiUrl]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setErro('');
    setCarregando(true);

    try {
      const emailNormalizado = email.trim().toLowerCase();

      const resposta = await fetch(`${apiUrl}/api/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: emailNormalizado, senha }),
      });

      const dados = await resposta.json().catch(() => ({}));

      if (!resposta.ok) {
        throw new Error(dados.erro || 'Erro ao tentar fazer login.');
      }

      if (!pareceJwtValido(dados?.token)) {
        throw new Error('Resposta de autenticação inválida do servidor.');
      }

      if (lembrarDispositivo) {
        localStorage.setItem(
          STORAGE_CREDENCIAIS_KEY,
          JSON.stringify({ email: emailNormalizado, senha })
        );
      } else {
        localStorage.removeItem(STORAGE_CREDENCIAIS_KEY);
      }

      let usuarioFinal = dados.usuario || {};
      try {
        const funcsRaw = localStorage.getItem(STORAGE_FUNCIONARIOS_KEY);
        if (funcsRaw) {
          const listaFuncs = JSON.parse(funcsRaw);
          if (Array.isArray(listaFuncs)) {
            const funcEncontrado = listaFuncs.find(
              (f) => f?.email && f.email.trim().toLowerCase() === emailNormalizado
            );
            if (funcEncontrado) {
              usuarioFinal = {
                ...usuarioFinal,
                nome: usuarioFinal.nome || funcEncontrado.nome,
                role:
                  usuarioFinal.role ||
                  usuarioFinal.perfil ||
                  funcEncontrado.perfilAcesso ||
                  'desenvolvedor',
                perfil:
                  usuarioFinal.perfil ||
                  usuarioFinal.role ||
                  funcEncontrado.perfilAcesso ||
                  'desenvolvedor',
                permissoes:
                  Array.isArray(usuarioFinal.permissoes) && usuarioFinal.permissoes.length > 0
                    ? usuarioFinal.permissoes
                    : funcEncontrado.permissoes,
              };
            }
          }
        }
      } catch {
        // segue com o retorno da API
      }

      sessionStorage.removeItem(BLOQUEIO_REDIRECT_KEY);
      localStorage.setItem('token', dados.token);
      localStorage.setItem('@gtsconect:usuario', JSON.stringify(usuarioFinal));

      window.location.replace('/dashboard');
    } catch (err) {
      if (err instanceof Error) {
        setErro(err.message);
      } else {
        setErro('Não foi possível conectar ao servidor.');
      }
      setCarregando(false);
    }
  };

  const linkRecuperarSenha = email.trim()
    ? `/recuperar-senha?email=${encodeURIComponent(email.trim().toLowerCase())}`
    : '/recuperar-senha';

  if (verificandoSessao) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 text-gray-700">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <Loader2 className="animate-spin text-blue-600" size={20} />
          <span>Verificando sessão...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-gray-50 text-gray-900">
      {/* COLUNA DA ESQUERDA: Formulário de Login */}
      <div className="flex flex-col justify-center w-full px-8 py-12 bg-white lg:w-5/12 sm:px-16 md:px-24 shadow-2xl z-10">
        <div className="w-full max-w-md mx-auto">
          <div className="flex items-center gap-2 mb-8 text-blue-600">
            <ShieldCheck size={32} className="stroke-[2.5]" />
            <span className="text-xl font-extrabold tracking-tight text-gray-900">
              GTS <span className="text-blue-600">CONECT</span>
            </span>
          </div>

          <h2 className="text-3xl font-bold tracking-tight text-gray-950">
            Seja bem-vindo de volta
          </h2>
          <p className="mt-2 text-sm text-gray-500 mb-8">
            Insira suas credenciais corporativas para acessar o painel.
          </p>

          {erro && (
            <div className="flex items-start gap-2.5 p-3.5 mb-6 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl animate-shake">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <span>{erro}</span>
            </div>
          )}

          <form onSubmit={handleLogin} autoComplete="on" className="space-y-5">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold uppercase tracking-wider text-gray-600"
              >
                E-mail Corporativo
              </label>
              <div className="relative mt-1">
                <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                  <Mail size={18} />
                </div>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  required
                  disabled={carregando}
                  className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 focus:bg-white transition-all text-sm outline-none text-gray-900 placeholder-gray-400 disabled:opacity-60"
                  placeholder="admin@gtsconect.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold uppercase tracking-wider text-gray-600"
                >
                  Senha de Acesso
                </label>
                <Link
                  href={linkRecuperarSenha}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
                >
                  Esqueceu a senha?
                </Link>
              </div>
              <div className="relative mt-1">
                <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                  <Lock size={18} />
                </div>
                <input
                  id="login-password"
                  name="password"
                  type={mostrarSenha ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  disabled={carregando}
                  className="w-full pl-10 pr-11 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 focus:bg-white transition-all text-sm outline-none text-gray-900 placeholder-gray-400 disabled:opacity-60"
                  placeholder="••••••••"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setMostrarSenha((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-gray-400 hover:text-gray-600 cursor-pointer"
                  tabIndex={-1}
                >
                  {mostrarSenha ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <div className="flex items-center">
              <input
                id="remember-me"
                type="checkbox"
                checked={lembrarDispositivo}
                onChange={(e) => setLembrarDispositivo(e.target.checked)}
                className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500 cursor-pointer"
              />
              <label
                htmlFor="remember-me"
                className="ml-2 text-xs font-medium text-gray-600 select-none cursor-pointer"
              >
                Lembrar dados neste dispositivo
              </label>
            </div>

            <button
              type="submit"
              disabled={carregando}
              className="flex items-center justify-center w-full gap-2 py-3.5 font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all shadow-lg shadow-blue-500/20 active:scale-[0.99] disabled:bg-blue-400 disabled:cursor-not-allowed cursor-pointer"
            >
              {carregando ? (
                <>
                  <Loader2 className="animate-spin" size={18} />
                  <span>Autenticando...</span>
                </>
              ) : (
                <>
                  <span>Entrar no Painel</span>
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>
        </div>
      </div>

      {/* COLUNA DA DIREITA */}
      <div className="hidden lg:flex flex-col justify-between w-7/12 bg-gradient-to-br from-slate-900 via-indigo-950 to-blue-950 p-16 relative overflow-hidden">
        <div className="absolute w-96 h-96 bg-blue-500/10 rounded-full blur-3xl -top-20 -right-20"></div>
        <div className="absolute w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl -bottom-20 -left-20"></div>
        <div></div>
        <div className="max-w-xl space-y-6 relative z-10">
          <span className="px-3 py-1 text-xs font-medium tracking-wide text-blue-400 bg-blue-500/10 rounded-full border border-blue-500/20">
            Controle Total do Seu Negócio
          </span>
          <h1 className="text-4xl font-extrabold tracking-tight text-white xl:text-5xl">
            Gerencie projetos, clientes e faturamento em um só lugar.
          </h1>
          <p className="text-lg text-slate-300 font-light leading-relaxed">
            Acompanhe o pipeline de desenvolvimento, controle parcelas atrasadas e veja o faturamento real do mês com clareza absoluta.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-6 p-6 bg-white/5 backdrop-blur-md rounded-2xl border border-white/10 relative z-10">
          <div>
            <p className="text-2xl font-bold text-white">100%</p>
            <p className="text-xs text-slate-400 font-medium uppercase tracking-wider mt-1">
              Interno e Seguro
            </p>
          </div>
          <div>
            <p className="text-2xl font-bold text-white">Faturamento</p>
            <p className="text-xs text-slate-400 font-medium uppercase tracking-wider mt-1">
              Duplo Controle
            </p>
          </div>
          <div>
            <p className="text-2xl font-bold text-white">Pipeline</p>
            <p className="text-xs text-slate-400 font-medium uppercase tracking-wider mt-1">
              Estilo Kanban
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}