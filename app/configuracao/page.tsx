'use client';
import { useState, useEffect, useCallback, FormEvent } from 'react';
import {
  User,
  Mail,
  Lock,
  ShieldCheck,
  KeyRound,
  RefreshCw,
  Eye,
  EyeOff,
  QrCode,
  MessageCircle,
  Wifi,
  WifiOff,
  LogOut,
} from 'lucide-react';
import Navbar from '../components/navbar';

interface EstadoWhatsApp {
  status: 'DESCONECTADO' | 'AGUARDANDO_QR' | 'CONECTANDO' | 'CONECTADO';
  conectado: boolean;
  qrCode: string | null;
  numero: string | null;
  erro: string | null;
}

export default function MinhaConta() {
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');

  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');

  const [carregando, setCarregando] = useState(false);
  const [buscandoDados, setBuscandoDados] = useState(true);
  const [mostrarSenhas, setMostrarSenhas] = useState(false);
  const [mensagem, setMensagem] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);

  const [zapEstado, setZapEstado] = useState<EstadoWhatsApp>({
    status: 'DESCONECTADO',
    conectado: false,
    qrCode: null,
    numero: null,
    erro: null,
  });
  const [carregandoZap, setCarregandoZap] = useState(false);
  const [feedbackZap, setFeedbackZap] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(
    null
  );

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  const getAuthHeaders = useCallback((isJson = false): HeadersInit => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    const headers: Record<string, string> = {};
    if (isJson) headers['Content-Type'] = 'application/json';
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  }, []);

  const consultarStatusWhatsApp = useCallback(async () => {
    try {
      const res = await fetch(`${apiUrl}/api/whatsapp/status`, {
        method: 'GET',
        headers: getAuthHeaders(false),
      });
      if (!res.ok) return;
      const data = await res.json();
      setZapEstado({
        status: data.status || 'DESCONECTADO',
        conectado: Boolean(data.conectado),
        qrCode: data.qrCode || null,
        numero: data.numero || null,
        erro: data.erro || null,
      });
    } catch {
      // Silencia falha momentânea de rede durante polling
    }
  }, [apiUrl, getAuthHeaders]);

  useEffect(() => {
    const carregarPerfilDoUsuario = async () => {
      try {
        const token = localStorage.getItem('token');
        if (!token) {
          setBuscandoDados(false);
          return;
        }

        const res = await fetch(`${apiUrl}/api/usuario/perfil`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (res.ok) {
          const dados = await res.json();
          setNome(dados.nome || '');
          setEmail(dados.email || '');
        } else {
          const usuarioSalvo = localStorage.getItem('user');
          if (usuarioSalvo) {
            const dadosLocais = JSON.parse(usuarioSalvo);
            setNome(dadosLocais.nome || dadosLocais.usuario?.nome || '');
            setEmail(dadosLocais.email || dadosLocais.usuario?.email || '');
          }
        }
      } catch (err) {
        console.error('Erro ao buscar dados do perfil:', err);
        const usuarioSalvo = localStorage.getItem('user');
        if (usuarioSalvo) {
          const dadosLocais = JSON.parse(usuarioSalvo);
          setNome(dadosLocais.nome || dadosLocais.usuario?.nome || '');
          setEmail(dadosLocais.email || dadosLocais.usuario?.email || '');
        }
      } finally {
        setBuscandoDados(false);
      }
    };

    carregarPerfilDoUsuario();
    consultarStatusWhatsApp();
  }, [apiUrl, consultarStatusWhatsApp]);

  useEffect(() => {
    if (zapEstado.status !== 'AGUARDANDO_QR' && zapEstado.status !== 'CONECTANDO') {
      return;
    }
    const timer = setInterval(() => {
      consultarStatusWhatsApp();
    }, 3000);
    return () => clearInterval(timer);
  }, [zapEstado.status, consultarStatusWhatsApp]);

  const handleConectarWhatsApp = async () => {
    setCarregandoZap(true);
    setFeedbackZap(null);
    try {
      const res = await fetch(`${apiUrl}/api/whatsapp/conectar`, {
        method: 'POST',
        headers: getAuthHeaders(false),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.erro || 'Erro ao iniciar conexão com o WhatsApp.');
      }
      setZapEstado({
        status: data.status || 'CONECTANDO',
        conectado: Boolean(data.conectado),
        qrCode: data.qrCode || null,
        numero: data.numero || null,
        erro: data.erro || null,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao conectar WhatsApp.';
      setFeedbackZap({ tipo: 'erro', texto: msg });
    } finally {
      setCarregandoZap(false);
    }
  };

  const handleDesconectarWhatsApp = async () => {
    setCarregandoZap(true);
    setFeedbackZap(null);
    try {
      const res = await fetch(`${apiUrl}/api/whatsapp/desconectar`, {
        method: 'POST',
        headers: getAuthHeaders(false),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.erro || 'Erro ao desconectar WhatsApp.');
      }
      setZapEstado({
        status: data.status || 'DESCONECTADO',
        conectado: Boolean(data.conectado),
        qrCode: data.qrCode || null,
        numero: data.numero || null,
        erro: data.erro || null,
      });
      setFeedbackZap({ tipo: 'sucesso', texto: 'Sessão do WhatsApp desconectada.' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao desconectar WhatsApp.';
      setFeedbackZap({ tipo: 'erro', texto: msg });
    } finally {
      setCarregandoZap(false);
    }
  };

  const handleAlterarSenha = async (e: FormEvent) => {
    e.preventDefault();
    setMensagem(null);

    if (novaSenha !== confirmarSenha) {
      setMensagem({ tipo: 'erro', texto: 'A nova senha e a confirmação não coincidem!' });
      return;
    }

    try {
      setCarregando(true);
      const token = localStorage.getItem('token');

      const res = await fetch(`${apiUrl}/api/usuario/alterar-senha`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ senhaAtual, novaSenha }),
      });

      if (res.ok) {
        setMensagem({ tipo: 'sucesso', texto: 'Senha atualizada com sucesso!' });
        setSenhaAtual('');
        setNovaSenha('');
        setConfirmarSenha('');
      } else {
        const dadosErro = await res.json();
        setMensagem({ tipo: 'erro', texto: dadosErro.erro || 'Erro ao atualizar a senha.' });
      }
    } catch {
      setMensagem({ tipo: 'erro', texto: 'Erro de conexão com o servidor.' });
    } finally {
      setCarregando(false);
    }
  };

  return (
    <Navbar>
      <div className="w-full min-h-screen bg-gray-50 p-6 md:p-8">
        <div className="max-w-4xl mx-auto space-y-8">
          <div className="border-b border-gray-200 pb-5">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-md">
                <User size={24} />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-950">Minha Conta</h1>
                <p className="text-xs text-gray-500">
                  Gerencie as informações do seu perfil, segurança e conexão do WhatsApp na GTS Conect.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-6 h-fit">
              <div className="flex flex-col items-center text-center pb-4 border-b border-gray-100">
                <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center font-extrabold text-xl border border-blue-100">
                  {nome ? nome.charAt(0).toUpperCase() : 'U'}
                </div>
                <h3 className="text-base font-bold text-gray-900 mt-3">
                  {buscandoDados ? 'Carregando...' : nome || 'Usuário'}
                </h3>
                <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md mt-1 uppercase border border-emerald-100">
                  Administrador
                </span>
              </div>

              <div className="space-y-4 text-xs">
                <div className="space-y-1">
                  <span className="text-gray-400 font-medium flex items-center gap-1.5">
                    <User size={13} /> Nome Completo
                  </span>
                  <input
                    type="text"
                    disabled
                    className="w-full font-semibold text-gray-800 bg-gray-50 px-3 py-2 rounded-xl border border-gray-200 min-h-[38px] outline-none"
                    value={buscandoDados ? 'Carregando...' : nome}
                  />
                </div>

                <div className="space-y-1">
                  <span className="text-gray-400 font-medium flex items-center gap-1.5">
                    <Mail size={13} /> E-mail de Acesso
                  </span>
                  <input
                    type="text"
                    disabled
                    className="w-full font-semibold text-gray-800 bg-gray-50 px-3 py-2 rounded-xl border border-gray-200 min-h-[38px] outline-none truncate"
                    value={buscandoDados ? 'Carregando...' : email}
                  />
                </div>
              </div>
            </div>

            <div className="md:col-span-2 space-y-6">
              <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-6">
                <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
                  <KeyRound size={18} className="text-blue-600" />
                  <h2 className="text-sm font-bold text-gray-900 uppercase tracking-wider">
                    Segurança e Alteração de Senha
                  </h2>
                </div>

                {mensagem && (
                  <div
                    className={`p-4 rounded-xl text-xs font-semibold border flex items-center gap-2 ${
                      mensagem.tipo === 'sucesso'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-red-50 text-red-800 border-red-200'
                    }`}
                  >
                    <ShieldCheck size={16} />
                    <span>{mensagem.texto}</span>
                  </div>
                )}

                <form onSubmit={handleAlterarSenha} className="space-y-4">
                  <div className="relative">
                    <label className="text-xs font-medium text-gray-600 flex items-center gap-1">
                      <Lock size={12} /> Senha Atual *
                    </label>
                    <div className="relative mt-1">
                      <input
                        type={mostrarSenhas ? 'text' : 'password'}
                        required
                        className="w-full pl-4 pr-10 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-sm"
                        placeholder="••••••••"
                        value={senhaAtual}
                        onChange={(e) => setSenhaAtual(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => setMostrarSenhas(!mostrarSenhas)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      >
                        {mostrarSenhas ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-medium text-gray-600 flex items-center gap-1">
                        <Lock size={12} /> Nova Senha *
                      </label>
                      <input
                        type={mostrarSenhas ? 'text' : 'password'}
                        required
                        className="w-full mt-1 px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-sm"
                        placeholder="Mínimo 6 caracteres"
                        value={novaSenha}
                        onChange={(e) => setNovaSenha(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-gray-600 flex items-center gap-1">
                        <Lock size={12} /> Confirmar Nova Senha *
                      </label>
                      <input
                        type={mostrarSenhas ? 'text' : 'password'}
                        required
                        className="w-full mt-1 px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-sm"
                        placeholder="Repita a nova senha"
                        value={confirmarSenha}
                        onChange={(e) => setConfirmarSenha(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="flex justify-end pt-4 border-t border-gray-100">
                    <button
                      type="submit"
                      disabled={carregando}
                      className="flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-xl shadow-md active:scale-95"
                    >
                      {carregando ? <RefreshCw size={16} className="animate-spin" /> : null}
                      <span>Atualizar Credenciais</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* CONEXÃO DO WHATSAPP / QR CODE */}
              <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
                  <div className="flex items-center gap-2">
                    <MessageCircle size={18} className="text-emerald-600" />
                    <h2 className="text-sm font-bold text-gray-900 uppercase tracking-wider">
                      Conexão do WhatsApp (Bot)
                    </h2>
                  </div>

                  {zapEstado.conectado ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-200">
                      <Wifi size={13} />
                      <span>Conectado</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-600 bg-gray-100 px-3 py-1 rounded-lg border border-gray-200">
                      <WifiOff size={13} />
                      <span>
                        {zapEstado.status === 'AGUARDANDO_QR'
                          ? 'Aguardando QR Code'
                          : zapEstado.status === 'CONECTANDO'
                            ? 'Iniciando...'
                            : 'Desconectado'}
                      </span>
                    </span>
                  )}
                </div>

                {feedbackZap && (
                  <div
                    className={`p-3.5 rounded-xl text-xs font-semibold border ${
                      feedbackZap.tipo === 'sucesso'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-red-50 text-red-800 border-red-200'
                    }`}
                  >
                    {feedbackZap.texto}
                  </div>
                )}

                {zapEstado.erro && (
                  <div className="p-3.5 rounded-xl text-xs font-semibold border bg-red-50 text-red-800 border-red-200">
                    {zapEstado.erro}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-gray-50 border border-gray-200/80 rounded-2xl p-4">
                  <div className="space-y-1 text-center sm:text-left">
                    <p className="text-sm font-bold text-gray-900">
                      {zapEstado.conectado
                        ? `Número conectado: +${zapEstado.numero || 'Ativo'}`
                        : 'Vincule o WhatsApp para envios em lote e recebimento de mensagens'}
                    </p>
                    <p className="text-xs text-gray-500">
                      {zapEstado.conectado
                        ? 'O bot está pronto para disparar mensagens e registrar respostas no sistema.'
                        : 'Clique em Gerar QR Code e leia com o WhatsApp no seu celular.'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={consultarStatusWhatsApp}
                      disabled={carregandoZap}
                      className="p-2.5 bg-white border border-gray-200 rounded-xl text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
                      title="Atualizar status"
                    >
                      <RefreshCw size={15} className={carregandoZap ? 'animate-spin' : ''} />
                    </button>

                    {zapEstado.conectado ? (
                      <button
                        type="button"
                        onClick={handleDesconectarWhatsApp}
                        disabled={carregandoZap}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-xl transition-colors cursor-pointer"
                      >
                        <LogOut size={14} />
                        <span>Desconectar</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleConectarWhatsApp}
                        disabled={carregandoZap}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl transition-colors cursor-pointer"
                      >
                        <QrCode size={14} />
                        <span>{carregandoZap ? 'Gerando...' : 'Gerar QR Code'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {!zapEstado.conectado && zapEstado.qrCode && (
                  <div className="flex flex-col items-center justify-center py-4 px-4 bg-white border border-dashed border-gray-300 rounded-2xl space-y-2">
                    <img
                      src={zapEstado.qrCode}
                      alt="QR Code do WhatsApp"
                      className="w-52 h-52 rounded-xl border border-gray-100"
                    />
                    <span className="text-xs font-medium text-gray-600">
                      Abra o WhatsApp &gt; Aparelhos conectados &gt; Conectar aparelho
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Navbar>
  );
}