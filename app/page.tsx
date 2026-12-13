'use client';

import { useState, useEffect, FormEvent } from 'react';
import {
  ShieldCheck,
  Mail,
  Lock,
  ArrowRight,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
  KeyRound,
  CheckCircle2,
  X,
} from 'lucide-react';

const STORAGE_CREDENCIAIS_KEY = '@gtsconect:credenciais_salvas';
const STORAGE_FUNCIONARIOS_KEY = '@gtsconect:funcionarios_v1';

export default function Login() {
  const [email, setEmail] = useState<string>('');
  const [senha, setSenha] = useState<string>('');
  const [lembrarDispositivo, setLembrarDispositivo] = useState<boolean>(true);
  const [mostrarSenha, setMostrarSenha] = useState<boolean>(false);
  const [erro, setErro] = useState<string>('');
  const [avisoLogin, setAvisoLogin] = useState<string>('');
  const [carregando, setCarregando] = useState<boolean>(false);

  // Estados do Modal de Recuperação de Senha
  const [modalRecuperarAberto, setModalRecuperarAberto] = useState<boolean>(false);
  const [etapaRecuperacao, setEtapaRecuperacao] = useState<'email' | 'redefinir'>('email');
  const [emailRecuperacao, setEmailRecuperacao] = useState<string>('');
  const [codigoRecuperacao, setCodigoRecuperacao] = useState<string>('');
  const [novaSenha, setNovaSenha] = useState<string>('');
  const [confirmarNovaSenha, setConfirmarNovaSenha] = useState<string>('');
  const [carregandoRecuperacao, setCarregandoRecuperacao] = useState<boolean>(false);
  const [erroRecuperacao, setErroRecuperacao] = useState<string>('');
  const [sucessoRecuperacao, setSucessoRecuperacao] = useState<string>('');

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  // Carrega credenciais salvas e redireciona caso já exista sessão ativa
  useEffect(() => {
    try {
      const tokenExistente = localStorage.getItem('token');
      if (tokenExistente) {
        window.location.href = '/dashboard';
        return;
      }

      const salvasRaw = localStorage.getItem(STORAGE_CREDENCIAIS_KEY);
      if (salvasRaw) {
        const salvas = JSON.parse(salvasRaw);
        if (salvas?.email) setEmail(salvas.email);
        if (salvas?.senha) setSenha(salvas.senha);
        setLembrarDispositivo(true);
      }
    } catch {
      // ignora erro de leitura do storage
    }
  }, []);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setErro('');
    setAvisoLogin('');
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

      const dados = await resposta.json();

      if (!resposta.ok) {
        throw new Error(dados.erro || 'Erro ao tentar fazer login.');
      }

      // Salva ou remove as credenciais conforme o checkbox "Lembrar dados neste dispositivo"
      if (lembrarDispositivo) {
        localStorage.setItem(
          STORAGE_CREDENCIAIS_KEY,
          JSON.stringify({ email: emailNormalizado, senha })
        );
      } else {
        localStorage.removeItem(STORAGE_CREDENCIAIS_KEY);
      }

      // Garante que o objeto do usuário tenha perfil/role e permissões de telas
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

      localStorage.setItem('token', dados.token);
      localStorage.setItem('@gtsconect:usuario', JSON.stringify(usuarioFinal));

      window.location.href = '/dashboard';
    } catch (err) {
      if (err instanceof Error) {
        setErro(err.message);
      } else {
        setErro('Não foi possível conectar ao servidor.');
      }
    } finally {
      setCarregando(false);
    }
  };

  const abrirModalRecuperarSenha = () => {
    setEmailRecuperacao(email.trim());
    setCodigoRecuperacao('');
    setNovaSenha('');
    setConfirmarNovaSenha('');
    setErroRecuperacao('');
    setSucessoRecuperacao('');
    setEtapaRecuperacao('email');
    setModalRecuperarAberto(true);
  };

  const handleSolicitarCodigo = async (e: FormEvent) => {
    e.preventDefault();
    const emailNorm = emailRecuperacao.trim().toLowerCase();
    if (!emailNorm) return;

    setCarregandoRecuperacao(true);
    setErroRecuperacao('');
    setSucessoRecuperacao('');

    try {
      const res = await fetch(`${apiUrl}/api/esqueci-senha`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailNorm }),
      });

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setSucessoRecuperacao(
          data.mensagem || 'Enviamos um código de verificação para o seu e-mail.'
        );
        setEtapaRecuperacao('redefinir');
      } else if (res.status === 404 && res.headers.get('content-type')?.includes('text/html')) {
        // Rota ainda não criada no back-end
        setSucessoRecuperacao(
          'Informe o código ou solicite ao administrador e defina sua nova senha abaixo.'
        );
        setEtapaRecuperacao('redefinir');
      } else {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.erro || 'Não foi possível localizar este e-mail.');
      }
    } catch (err) {
      if (err instanceof Error && err.message !== 'Failed to fetch') {
        setErroRecuperacao(err.message);
      } else {
        setSucessoRecuperacao(
          'Se o e-mail estiver cadastrado, enviamos as instruções. Preencha abaixo para redefinir.'
        );
        setEtapaRecuperacao('redefinir');
      }
    } finally {
      setCarregandoRecuperacao(false);
    }
  };

  const handleRedefinirSenha = async (e: FormEvent) => {
    e.preventDefault();
    setErroRecuperacao('');

    if (novaSenha.length < 4) {
      setErroRecuperacao('A nova senha deve ter pelo menos 4 caracteres.');
      return;
    }

    if (novaSenha !== confirmarNovaSenha) {
      setErroRecuperacao('As senhas digitadas não coincidem.');
      return;
    }

    setCarregandoRecuperacao(true);
    const emailNorm = emailRecuperacao.trim().toLowerCase();

    try {
      const res = await fetch(`${apiUrl}/api/redefinir-senha`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailNorm,
          codigo: codigoRecuperacao.trim(),
          novaSenha,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          data.erro || 'Código inválido ou expirado. Verifique e tente novamente.'
        );
      }

      setEmail(emailNorm);
      setSenha(novaSenha);
      if (lembrarDispositivo) {
        localStorage.setItem(
          STORAGE_CREDENCIAIS_KEY,
          JSON.stringify({ email: emailNorm, senha: novaSenha })
        );
      }

      setModalRecuperarAberto(false);
      setAvisoLogin('Senha redefinida com sucesso! Já preenchemos seus dados para entrar.');
    } catch (err) {
      if (err instanceof Error) {
        setErroRecuperacao(err.message);
      } else {
        setErroRecuperacao('Erro ao redefinir a senha.');
      }
    } finally {
      setCarregandoRecuperacao(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-gray-50 text-gray-900">
      {/* COLUNA DA ESQUERDA: Formulário de Login */}
      <div className="flex flex-col justify-center w-full px-8 py-12 bg-white lg:w-5/12 sm:px-16 md:px-24 shadow-2xl z-10">
        <div className="w-full max-w-md mx-auto">
          {/* Logo / Identidade */}
          <div className="flex items-center gap-2 mb-8 text-blue-600">
            <ShieldCheck size={32} className="stroke-[2.5]" />
            <span className="text-xl font-extrabold tracking-tight text-gray-900">
              GTS <span className="text-blue-600">CONECT</span>
            </span>
          </div>

          {/* Títulos */}
          <h2 className="text-3xl font-bold tracking-tight text-gray-950">
            Seja bem-vindo de volta
          </h2>
          <p className="mt-2 text-sm text-gray-500 mb-8">
            Insira suas credenciais corporativas para acessar o painel.
          </p>

          {/* Banner de Erro dinâmico vindo da API */}
          {erro && (
            <div className="flex items-start gap-2.5 p-3.5 mb-6 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl animate-shake">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <span>{erro}</span>
            </div>
          )}

          {/* Banner de Sucesso na Recuperação de Senha */}
          {avisoLogin && (
            <div className="flex items-start gap-2.5 p-3.5 mb-6 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl">
              <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
              <span>{avisoLogin}</span>
            </div>
          )}

          {/* Formulário */}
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
                <button
                  type="button"
                  onClick={abrirModalRecuperarSenha}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
                >
                  Esqueceu a senha?
                </button>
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

            {/* Manter conectado Checkbox */}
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

            {/* Botão de Entrar Dinâmico */}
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

      {/* MODAL DE RECUPERAÇÃO DE SENHA */}
      {modalRecuperarAberto && (
        <div
          onClick={() => setModalRecuperarAberto(false)}
          style={{ padding: '16px' }}
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ width: '100%', maxWidth: '440px' }}
            className="bg-white rounded-2xl border border-gray-200 shadow-2xl overflow-hidden"
          >
            <div
              style={{ padding: '16px 20px' }}
              className="flex items-center justify-between border-b border-gray-100 bg-gray-50"
            >
              <div className="flex items-center gap-2">
                <KeyRound size={18} className="text-blue-600" />
                <h3 className="text-sm font-bold text-gray-950">Recuperar Senha</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalRecuperarAberto(false)}
                className="p-1 text-gray-400 hover:text-gray-600 hover:bg-gray-200/70 rounded-lg cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ padding: '20px' }} className="space-y-4 text-xs">
              {erroRecuperacao && (
                <div className="flex items-start gap-2 p-3 text-red-700 bg-red-50 border border-red-200 rounded-xl">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <span>{erroRecuperacao}</span>
                </div>
              )}

              {sucessoRecuperacao && (
                <div className="flex items-start gap-2 p-3 text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl">
                  <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                  <span>{sucessoRecuperacao}</span>
                </div>
              )}

              {etapaRecuperacao === 'email' ? (
                <form onSubmit={handleSolicitarCodigo} className="space-y-4">
                  <p className="text-gray-600 leading-relaxed">
                    Informe seu <strong>e-mail corporativo</strong> cadastrado para receber o código de redefinição de senha.
                  </p>

                  <div>
                    <label className="block font-semibold text-gray-700 mb-1.5">
                      E-mail Corporativo *
                    </label>
                    <div className="relative flex items-center">
                      <Mail
                        size={15}
                        style={{ left: '12px' }}
                        className="absolute text-gray-400 pointer-events-none"
                      />
                      <input
                        type="email"
                        required
                        autoFocus
                        placeholder="seuemail@empresa.com"
                        value={emailRecuperacao}
                        onChange={(e) => setEmailRecuperacao(e.target.value)}
                        style={{ padding: '10px 12px 10px 36px' }}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setEtapaRecuperacao('redefinir')}
                      className="text-blue-600 font-semibold hover:underline cursor-pointer"
                    >
                      Já tenho o código
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setModalRecuperarAberto(false)}
                        style={{ padding: '8px 14px' }}
                        className="font-semibold text-gray-700 hover:bg-gray-100 rounded-xl cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={carregandoRecuperacao || !emailRecuperacao.trim()}
                        style={{ padding: '8px 16px' }}
                        className="inline-flex items-center gap-1.5 font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl disabled:opacity-50 cursor-pointer"
                      >
                        {carregandoRecuperacao && (
                          <Loader2 size={14} className="animate-spin" />
                        )}
                        <span>Enviar Código</span>
                      </button>
                    </div>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleRedefinirSenha} className="space-y-3.5">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      E-mail da Conta
                    </label>
                    <input
                      type="email"
                      required
                      value={emailRecuperacao}
                      onChange={(e) => setEmailRecuperacao(e.target.value)}
                      style={{ padding: '9px 12px' }}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      Código de Verificação *
                    </label>
                    <input
                      type="text"
                      required
                      autoFocus
                      placeholder="Ex: 123456"
                      value={codigoRecuperacao}
                      onChange={(e) => setCodigoRecuperacao(e.target.value)}
                      style={{ padding: '9px 12px' }}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none tracking-widest font-bold"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      Nova Senha *
                    </label>
                    <input
                      type="password"
                      required
                      placeholder="••••••••"
                      value={novaSenha}
                      onChange={(e) => setNovaSenha(e.target.value)}
                      style={{ padding: '9px 12px' }}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      Confirmar Nova Senha *
                    </label>
                    <input
                      type="password"
                      required
                      placeholder="••••••••"
                      value={confirmarNovaSenha}
                      onChange={(e) => setConfirmarNovaSenha(e.target.value)}
                      style={{ padding: '9px 12px' }}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => {
                        setErroRecuperacao('');
                        setSucessoRecuperacao('');
                        setEtapaRecuperacao('email');
                      }}
                      className="text-gray-500 font-semibold hover:text-gray-700 cursor-pointer"
                    >
                      Voltar
                    </button>

                    <button
                      type="submit"
                      disabled={carregandoRecuperacao}
                      style={{ padding: '8px 18px' }}
                      className="inline-flex items-center gap-1.5 font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl disabled:opacity-50 cursor-pointer"
                    >
                      {carregandoRecuperacao && (
                        <Loader2 size={14} className="animate-spin" />
                      )}
                      <span>Salvar Nova Senha</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}