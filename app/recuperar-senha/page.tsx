'use client';

import { useState, useEffect, FormEvent } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Mail,
  KeyRound,
  Lock,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Eye,
  EyeOff,
} from 'lucide-react';

type EtapaRecuperar = 'solicitar_codigo' | 'validar_codigo' | 'nova_senha' | 'concluido';

export default function RecuperarSenhaPage() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  const [etapa, setEtapa] = useState<EtapaRecuperar>('solicitar_codigo');
  const [email, setEmail] = useState<string>('');
  const [codigo, setCodigo] = useState<string>('');
  const [novaSenha, setNovaSenha] = useState<string>('');
  const [confirmarNovaSenha, setConfirmarNovaSenha] = useState<string>('');
  const [mostrarSenha, setMostrarSenha] = useState<boolean>(false);

  const [carregando, setCarregando] = useState<boolean>(false);
  const [erro, setErro] = useState<string>('');
  const [aviso, setAviso] = useState<string>('');

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const emailParam = params.get('email');
      if (emailParam) {
        setEmail(emailParam.trim().toLowerCase());
      }
    } catch {
      // ignora erro de query
    }
  }, []);

  const handleSolicitarCodigo = async (e: FormEvent) => {
    e.preventDefault();
    setErro('');
    setAviso('');

    const emailNormalizado = email.trim().toLowerCase();
    if (!emailNormalizado) {
      setErro('Informe o seu e-mail corporativo.');
      return;
    }

    setCarregando(true);
    try {
      let res = await fetch(`${apiUrl}/api/esqueci-senha`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailNormalizado }),
      });

      if (!res.ok && res.status === 404) {
        res = await fetch(`${apiUrl}/api/auth/esqueceu-senha`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: emailNormalizado }),
        });
      }

      const dados = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          dados.erro || dados.message || 'Não foi possível gerar o código de recuperação.'
        );
      }

      setEmail(emailNormalizado);
      setCodigo('');
      setAviso(
        dados.mensagem ||
          'Código enviado! Digite-o abaixo para validar e liberar a troca de senha.'
      );
      setEtapa('validar_codigo');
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

  const handleValidarCodigo = async (e: FormEvent) => {
    e.preventDefault();
    setErro('');
    setAviso('');

    const codigoLimpo = codigo.trim();
    if (!codigoLimpo) {
      setErro('Informe o código de recuperação.');
      return;
    }

    setCarregando(true);
    try {
      const emailNormalizado = email.trim().toLowerCase();

      // Tenta rota dedicada de validação de código caso exista no back-end
      let res = await fetch(`${apiUrl}/api/validar-codigo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailNormalizado, codigo: codigoLimpo }),
      });

      if (!res.ok && res.status === 404) {
        res = await fetch(`${apiUrl}/api/auth/validar-codigo`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: emailNormalizado, codigo: codigoLimpo }),
        });
      }

      // Caso o back-end ainda não tenha /validar-codigo, valida o código no /redefinir-senha
      // sem enviar senha final (somente se o servidor suportar dryRun/validarApenas)
      if (!res.ok && res.status === 404) {
        res = await fetch(`${apiUrl}/api/redefinir-senha`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: emailNormalizado,
            codigo: codigoLimpo,
            validarApenas: true,
          }),
        });
      }

      const dados = await res.json().catch(() => ({}));

      if (!res.ok || dados.valido === false) {
        throw new Error(
          dados.erro || dados.message || 'Código inválido ou expirado. Tente novamente.'
        );
      }

      setNovaSenha('');
      setConfirmarNovaSenha('');
      setAviso('Código validado com sucesso! Agora defina sua nova senha.');
      setEtapa('nova_senha');
    } catch (err) {
      if (err instanceof Error) {
        setErro(err.message);
      } else {
        setErro('Não foi possível validar o código.');
      }
    } finally {
      setCarregando(false);
    }
  };

  const handleSalvarNovaSenha = async (e: FormEvent) => {
    e.preventDefault();
    setErro('');

    if (novaSenha.length < 4) {
      setErro('A nova senha deve ter pelo menos 4 caracteres.');
      return;
    }

    if (novaSenha !== confirmarNovaSenha) {
      setErro('As senhas digitadas não coincidem.');
      return;
    }

    setCarregando(true);
    try {
      const emailNormalizado = email.trim().toLowerCase();
      const codigoLimpo = codigo.trim();

      const payload = {
        email: emailNormalizado,
        codigo: codigoLimpo,
        novaSenha,
        senha: novaSenha,
      };

      let res = await fetch(`${apiUrl}/api/redefinir-senha`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok && res.status === 404) {
        res = await fetch(`${apiUrl}/api/auth/redefinir-senha`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      const dados = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(dados.erro || dados.message || 'Erro ao salvar a nova senha.');
      }

      setEtapa('concluido');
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

  return (
    <div className="flex min-h-screen bg-gray-50 text-gray-900">
      {/* COLUNA DA ESQUERDA: Fluxo em Etapas */}
      <div className="flex flex-col justify-center w-full px-8 py-12 bg-white lg:w-5/12 sm:px-16 md:px-24 shadow-2xl z-10">
        <div className="w-full max-w-md mx-auto">
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-2 text-blue-600">
              <ShieldCheck size={32} className="stroke-[2.5]" />
              <span className="text-xl font-extrabold tracking-tight text-gray-900">
                GTS <span className="text-blue-600">CONECT</span>
              </span>
            </div>

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-blue-600 transition-colors"
            >
              <ArrowLeft size={14} />
              <span>Voltar ao login</span>
            </Link>
          </div>

          <h2 className="text-3xl font-bold tracking-tight text-gray-950">
            Recuperar senha
          </h2>
          <p className="mt-2 text-sm text-gray-500 mb-8">
            {etapa === 'solicitar_codigo' &&
              'Informe seu e-mail corporativo para solicitar o código de recuperação.'}
            {etapa === 'validar_codigo' &&
              'Digite o código gerado para validar sua conta e liberar a troca de senha.'}
            {etapa === 'nova_senha' &&
              'Código validado! Agora digite e confirme sua nova senha.'}
            {etapa === 'concluido' &&
              'Sua senha foi redefinida com sucesso. Volte para o login para entrar.'}
          </p>

          {erro && (
            <div className="flex items-start gap-2.5 p-3.5 mb-6 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <span>{erro}</span>
            </div>
          )}

          {aviso && etapa !== 'concluido' && (
            <div className="flex items-start gap-2.5 p-3.5 mb-6 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl">
              <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
              <span>{aviso}</span>
            </div>
          )}

          {/* ETAPA 1: SOLICITAR CÓDIGO */}
          {etapa === 'solicitar_codigo' && (
            <form onSubmit={handleSolicitarCodigo} autoComplete="on" className="space-y-5">
              <div>
                <label
                  htmlFor="recuperar-email"
                  className="block text-xs font-semibold uppercase tracking-wider text-gray-600"
                >
                  E-mail Corporativo
                </label>
                <div className="relative mt-1">
                  <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                    <Mail size={18} />
                  </div>
                  <input
                    id="recuperar-email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    required
                    autoFocus
                    disabled={carregando}
                    className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 focus:bg-white transition-all text-sm outline-none text-gray-900 placeholder-gray-400 disabled:opacity-60"
                    placeholder="admin@gtsconect.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={carregando}
                className="flex items-center justify-center w-full gap-2 py-3.5 font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all shadow-lg shadow-blue-500/20 active:scale-[0.99] disabled:bg-blue-400 disabled:cursor-not-allowed cursor-pointer"
              >
                {carregando ? (
                  <>
                    <Loader2 className="animate-spin" size={18} />
                    <span>Gerando código...</span>
                  </>
                ) : (
                  <>
                    <span>Enviar Código</span>
                    <ArrowRight size={18} />
                  </>
                )}
              </button>
            </form>
          )}

          {/* ETAPA 2: VALIDAR CÓDIGO (LIBERA A TROCA DE SENHA SOMENTE APÓS VALIDAR) */}
          {etapa === 'validar_codigo' && (
            <form onSubmit={handleValidarCodigo} autoComplete="off" className="space-y-5">
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs">
                <span className="text-gray-600 truncate">
                  Conta: <strong className="text-gray-900">{email}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setErro('');
                    setAviso('');
                    setEtapa('solicitar_codigo');
                  }}
                  className="font-semibold text-blue-600 hover:underline shrink-0 cursor-pointer"
                >
                  Trocar e-mail
                </button>
              </div>

              <div>
                <label
                  htmlFor="codigo-recuperacao"
                  className="block text-xs font-semibold uppercase tracking-wider text-gray-600"
                >
                  Código de Recuperação
                </label>
                <div className="relative mt-1">
                  <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                    <KeyRound size={18} />
                  </div>
                  <input
                    id="codigo-recuperacao"
                    name="codigo"
                    type="text"
                    required
                    autoFocus
                    disabled={carregando}
                    className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 focus:bg-white transition-all text-sm font-bold tracking-widest outline-none text-gray-900 placeholder-gray-400 disabled:opacity-60"
                    placeholder="Ex: 123456"
                    value={codigo}
                    onChange={(e) => setCodigo(e.target.value)}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={carregando}
                className="flex items-center justify-center w-full gap-2 py-3.5 font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all shadow-lg shadow-blue-500/20 active:scale-[0.99] disabled:bg-blue-400 disabled:cursor-not-allowed cursor-pointer"
              >
                {carregando ? (
                  <>
                    <Loader2 className="animate-spin" size={18} />
                    <span>Validando código...</span>
                  </>
                ) : (
                  <>
                    <span>Validar Código</span>
                    <ArrowRight size={18} />
                  </>
                )}
              </button>
            </form>
          )}

          {/* ETAPA 3: DEFINIR NOVA SENHA (SÓ APARECE APÓS CÓDIGO VALIDADO) */}
          {etapa === 'nova_senha' && (
            <form onSubmit={handleSalvarNovaSenha} autoComplete="off" className="space-y-5">
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900">
                <span className="truncate">
                  Código validado para <strong>{email}</strong>
                </span>
              </div>

              <div>
                <label
                  htmlFor="nova-senha"
                  className="block text-xs font-semibold uppercase tracking-wider text-gray-600"
                >
                  Nova Senha
                </label>
                <div className="relative mt-1">
                  <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                    <Lock size={18} />
                  </div>
                  <input
                    id="nova-senha"
                    name="new-password"
                    type={mostrarSenha ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    autoFocus
                    disabled={carregando}
                    className="w-full pl-10 pr-11 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 focus:bg-white transition-all text-sm outline-none text-gray-900 placeholder-gray-400 disabled:opacity-60"
                    placeholder="••••••••"
                    value={novaSenha}
                    onChange={(e) => setNovaSenha(e.target.value)}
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

              <div>
                <label
                  htmlFor="confirmar-nova-senha"
                  className="block text-xs font-semibold uppercase tracking-wider text-gray-600"
                >
                  Confirmar Nova Senha
                </label>
                <div className="relative mt-1">
                  <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                    <Lock size={18} />
                  </div>
                  <input
                    id="confirmar-nova-senha"
                    name="confirm-new-password"
                    type={mostrarSenha ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    disabled={carregando}
                    className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 focus:bg-white transition-all text-sm outline-none text-gray-900 placeholder-gray-400 disabled:opacity-60"
                    placeholder="••••••••"
                    value={confirmarNovaSenha}
                    onChange={(e) => setConfirmarNovaSenha(e.target.value)}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={carregando}
                className="flex items-center justify-center w-full gap-2 py-3.5 font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all shadow-lg shadow-blue-500/20 active:scale-[0.99] disabled:bg-blue-400 disabled:cursor-not-allowed cursor-pointer"
              >
                {carregando ? (
                  <>
                    <Loader2 className="animate-spin" size={18} />
                    <span>Salvando senha...</span>
                  </>
                ) : (
                  <>
                    <span>Salvar Nova Senha</span>
                    <ArrowRight size={18} />
                  </>
                )}
              </button>
            </form>
          )}

          {/* ETAPA 4: CONCLUÍDO */}
          {etapa === 'concluido' && (
            <div className="p-6 bg-gray-50 border border-gray-200 rounded-2xl text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 size={26} />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-gray-950">Senha alterada!</h3>
                <p className="text-xs text-gray-500">
                  A senha de <strong>{email}</strong> foi redefinida com sucesso.
                </p>
              </div>
              <Link
                href="/"
                className="flex items-center justify-center w-full gap-2 py-3 font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all shadow-lg shadow-blue-500/20"
              >
                <span>Voltar para o Login</span>
                <ArrowRight size={18} />
              </Link>
            </div>
          )}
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