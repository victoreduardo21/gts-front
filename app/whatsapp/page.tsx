'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Send,
  RefreshCw,
  CheckCheck,
  Clock,
  AlertCircle,
  QrCode,
  Wifi,
  WifiOff,
  MessageCircle,
  Plus,
  X,
} from 'lucide-react';
import Link from 'next/link';
import Navbar from '../components/navbar';

interface Conversa {
  _id: string;
  numero: string;
  contatoNome?: string;
  empresaNome?: string;
  leadId?: string | null;
  ultimaMensagem: string;
  ultimaDirecao: 'RECEBIDA' | 'ENVIADA';
  ultimaData: string;
  naoLidas: number;
}

interface MensagemZap {
  _id: string;
  numero: string;
  contatoNome?: string;
  empresaNome?: string;
  leadId?: string | null;
  direcao: 'RECEBIDA' | 'ENVIADA';
  corpo: string;
  status: 'PENDENTE' | 'ENVIADA' | 'ERRO' | 'RECEBIDA';
  createdAt: string;
}

function formatarTelefoneExibicao(numero: string) {
  const digits = (numero || '').replace(/\D/g, '');
  const semPais = digits.startsWith('55') && digits.length > 11 ? digits.slice(2) : digits;
  if (semPais.length === 11) {
    return semPais.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
  }
  if (semPais.length === 10) {
    return semPais.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3');
  }
  return numero;
}

function formatarHora(dataStr?: string) {
  if (!dataStr) return '';
  const d = new Date(dataStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function obterIniciais(titulo: string) {
  const limpo = (titulo || '').trim();
  if (!limpo) return 'WA';
  const partes = limpo.split(/\s+/);
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0]}${partes[1][0]}`.toUpperCase();
}

export default function WhatsAppMensagensPage() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  const getAuthHeaders = useCallback((isJson = false): HeadersInit => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    const headers: Record<string, string> = {};
    if (isJson) headers['Content-Type'] = 'application/json';
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  }, []);

  const [conversas, setConversas] = useState<Conversa[]>([]);
  const [numeroSelecionado, setNumeroSelecionado] = useState<string | null>(null);
  const [mensagens, setMensagens] = useState<MensagemZap[]>([]);
  const [filtroBusca, setFiltroBusca] = useState('');
  const [abaFiltro, setAbaFiltro] = useState<'TODAS' | 'NAO_LIDAS'>('TODAS');
  const [novoTexto, setNovoTexto] = useState('');
  const [conectado, setConectado] = useState<boolean | null>(null);

  // Nova conversa manual
  const [modalNovoAberto, setModalNovoAberto] = useState(false);
  const [novoNumeroDestino, setNovoNumeroDestino] = useState('');
  const [novoNomeDestino, setNovoNomeDestino] = useState('');
  const [primeiraMensagem, setPrimeiraMensagem] = useState('');

  const [carregandoConversas, setCarregandoConversas] = useState(true);
  const [carregandoMensagens, setCarregandoMensagens] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const fimMensagensRef = useRef<HTMLDivElement | null>(null);

  const verificarStatus = useCallback(async () => {
    try {
      const res = await fetch(`${apiUrl}/api/whatsapp/status`, {
        headers: getAuthHeaders(false),
      });
      if (!res.ok) return;
      const data = await res.json();
      setConectado(Boolean(data.conectado));
    } catch {
      // Silencia falha momentânea
    }
  }, [apiUrl, getAuthHeaders]);

  const carregarConversas = useCallback(
    async (silencioso = false) => {
      if (!silencioso) setCarregandoConversas(true);
      try {
        const res = await fetch(`${apiUrl}/api/whatsapp/conversas`, {
          headers: getAuthHeaders(false),
        });
        if (res.status === 401 || res.status === 403) {
          window.location.href = '/';
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        const lista: Conversa[] = data.conversas || [];
        setConversas(lista);
        setNumeroSelecionado((atual) => atual || (lista[0] ? lista[0].numero : null));
      } catch {
        // Silencia falha momentânea
      } finally {
        if (!silencioso) setCarregandoConversas(false);
      }
    },
    [apiUrl, getAuthHeaders]
  );

  const carregarMensagens = useCallback(
    async (numero: string, silencioso = false) => {
      if (!numero) return;
      if (!silencioso) setCarregandoMensagens(true);
      try {
        const res = await fetch(`${apiUrl}/api/whatsapp/mensagens/${encodeURIComponent(numero)}`, {
          headers: getAuthHeaders(false),
        });
        if (!res.ok) return;
        const data = await res.json();
        setMensagens(data.mensagens || []);
        setConversas((prev) =>
          prev.map((c) => (c.numero === numero ? { ...c, naoLidas: 0 } : c))
        );
      } catch {
        // Silencia falha momentânea
      } finally {
        if (!silencioso) setCarregandoMensagens(false);
      }
    },
    [apiUrl, getAuthHeaders]
  );

  useEffect(() => {
    verificarStatus();
    carregarConversas(false);
  }, [verificarStatus, carregarConversas]);

  useEffect(() => {
    if (numeroSelecionado) {
      carregarMensagens(numeroSelecionado, false);
    }
  }, [numeroSelecionado, carregarMensagens]);

  useEffect(() => {
    fimMensagensRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [mensagens.length, numeroSelecionado]);

  useEffect(() => {
    const intervalo = setInterval(() => {
      carregarConversas(true);
      if (numeroSelecionado) {
        carregarMensagens(numeroSelecionado, true);
      }
    }, 4000);
    return () => clearInterval(intervalo);
  }, [carregarConversas, carregarMensagens, numeroSelecionado]);

  const conversaAtiva = useMemo(
    () => conversas.find((c) => c.numero === numeroSelecionado) || null,
    [conversas, numeroSelecionado]
  );

  const totalNaoLidas = useMemo(
    () => conversas.reduce((acc, c) => acc + (c.naoLidas || 0), 0),
    [conversas]
  );

  const conversasFiltradas = useMemo(() => {
    const termo = filtroBusca.trim().toLowerCase();
    return conversas.filter((c) => {
      if (abaFiltro === 'NAO_LIDAS' && (!c.naoLidas || c.naoLidas <= 0)) {
        return false;
      }
      if (!termo) return true;
      const nome = (c.contatoNome || '').toLowerCase();
      const empresa = (c.empresaNome || '').toLowerCase();
      const num = (c.numero || '').toLowerCase();
      const ultima = (c.ultimaMensagem || '').toLowerCase();
      return (
        nome.includes(termo) ||
        empresa.includes(termo) ||
        num.includes(termo) ||
        ultima.includes(termo)
      );
    });
  }, [conversas, filtroBusca, abaFiltro]);

  const dispararMensagem = async (
    destino: string,
    texto: string,
    contatoNome?: string,
    empresaNome?: string,
    leadId?: string | null
  ) => {
    setEnviando(true);
    setErro(null);
    try {
      const res = await fetch(`${apiUrl}/api/whatsapp/enviar`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          numero: destino,
          mensagem: texto,
          contatoNome,
          empresaNome,
          leadId: leadId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.erro || 'Erro ao enviar mensagem.');
      }

      const numeroSalvo = data.registro?.numero || destino;
      setNumeroSelecionado(numeroSalvo);
      await Promise.all([carregarConversas(true), carregarMensagens(numeroSalvo, true)]);
      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao enviar mensagem.';
      setErro(msg);
      return false;
    } finally {
      setEnviando(false);
    }
  };

  const handleEnviarMensagem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!numeroSelecionado || !novoTexto.trim()) return;
    const ok = await dispararMensagem(
      numeroSelecionado,
      novoTexto.trim(),
      conversaAtiva?.contatoNome,
      conversaAtiva?.empresaNome,
      conversaAtiva?.leadId
    );
    if (ok) setNovoTexto('');
  };

  const handleIniciarNovaConversa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novoNumeroDestino.trim() || !primeiraMensagem.trim()) return;
    const ok = await dispararMensagem(
      novoNumeroDestino.trim(),
      primeiraMensagem.trim(),
      novoNomeDestino.trim() || undefined,
      novoNomeDestino.trim() || undefined,
      null
    );
    if (ok) {
      setModalNovoAberto(false);
      setNovoNumeroDestino('');
      setNovoNomeDestino('');
      setPrimeiraMensagem('');
    }
  };

  return (
    <Navbar>
      {/* Container principal travado em 2 colunas lado a lado */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          width: '100%',
          height: 'calc(100vh - 64px)',
          backgroundColor: '#111b21',
          color: '#e9edef',
          overflow: 'hidden',
        }}
      >
        {/* COLUNA 1: LISTA DE CONVERSAS (ESQUERDA) */}
        <aside
          style={{
            width: '340px',
            minWidth: '340px',
            maxWidth: '340px',
            height: '100%',
            backgroundColor: '#111b21',
            borderRight: '1px solid #222e35',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          {/* Cabeçalho da lista */}
          <div
            style={{
              height: '58px',
              padding: '0 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderBottom: '1px solid #222e35',
              flexShrink: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '18px', fontWeight: 700, color: '#e9edef' }}>
                WhatsApp
              </span>
              {conectado === true && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '2px 8px',
                    borderRadius: '999px',
                    fontSize: '11px',
                    fontWeight: 600,
                    backgroundColor: 'rgba(0, 168, 132, 0.2)',
                    color: '#00a884',
                  }}
                >
                  <Wifi size={11} /> Online
                </span>
              )}
              {conectado === false && (
                <Link
                  href="/minha-conta"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '2px 8px',
                    borderRadius: '999px',
                    fontSize: '11px',
                    fontWeight: 600,
                    backgroundColor: 'rgba(245, 158, 11, 0.2)',
                    color: '#fcd34d',
                    textDecoration: 'none',
                  }}
                >
                  <WifiOff size={11} /> Conectar
                </Link>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                onClick={() => setModalNovoAberto(true)}
                title="Nova conversa"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '6px 10px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#00a884',
                  color: '#111b21',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <Plus size={14} /> Nova
              </button>

              <button
                type="button"
                onClick={() => {
                  verificarStatus();
                  carregarConversas(false);
                  if (numeroSelecionado) carregarMensagens(numeroSelecionado, false);
                }}
                title="Atualizar"
                style={{
                  padding: '6px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: 'transparent',
                  color: '#aebac1',
                  cursor: 'pointer',
                }}
              >
                <RefreshCw size={15} className={carregandoConversas ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>

          {/* Busca + Abas */}
          <div
            style={{
              padding: '10px 12px',
              borderBottom: '1px solid #222e35',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              flexShrink: 0,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                backgroundColor: '#202c33',
                borderRadius: '8px',
                padding: '0 10px',
                height: '34px',
              }}
            >
              <Search size={14} style={{ color: '#8696a0', marginRight: '8px', flexShrink: 0 }} />
              <input
                type="text"
                value={filtroBusca}
                onChange={(e) => setFiltroBusca(e.target.value)}
                placeholder="Buscar contato ou número..."
                style={{
                  width: '100%',
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: '#e9edef',
                  fontSize: '12px',
                }}
              />
            </div>

            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                onClick={() => setAbaFiltro('TODAS')}
                style={{
                  padding: '4px 12px',
                  borderRadius: '999px',
                  border: 'none',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  backgroundColor: abaFiltro === 'TODAS' ? '#0a332c' : '#202c33',
                  color: abaFiltro === 'TODAS' ? '#00a884' : '#8696a0',
                }}
              >
                Todas ({conversas.length})
              </button>
              <button
                type="button"
                onClick={() => setAbaFiltro('NAO_LIDAS')}
                style={{
                  padding: '4px 12px',
                  borderRadius: '999px',
                  border: 'none',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  backgroundColor: abaFiltro === 'NAO_LIDAS' ? '#0a332c' : '#202c33',
                  color: abaFiltro === 'NAO_LIDAS' ? '#00a884' : '#8696a0',
                }}
              >
                Não lidas {totalNaoLidas > 0 ? `(${totalNaoLidas})` : ''}
              </button>
            </div>
          </div>

          {/* Lista rolável de contatos */}
          <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden' }}>
            {carregandoConversas ? (
              <div style={{ padding: '24px', textAlign: 'center', fontSize: '12px', color: '#8696a0' }}>
                Carregando conversas...
              </div>
            ) : conversasFiltradas.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', fontSize: '12px', color: '#8696a0' }}>
                Nenhuma conversa encontrada.
              </div>
            ) : (
              conversasFiltradas.map((conv) => {
                const ativa = conv.numero === numeroSelecionado;
                const titulo =
                  conv.empresaNome ||
                  conv.contatoNome ||
                  formatarTelefoneExibicao(conv.numero);

                return (
                  <button
                    key={conv.numero}
                    type="button"
                    onClick={() => setNumeroSelecionado(conv.numero)}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '10px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      border: 'none',
                      borderBottom: '1px solid rgba(34, 46, 53, 0.7)',
                      backgroundColor: ativa ? '#2a3942' : 'transparent',
                      cursor: 'pointer',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: '999px',
                        backgroundColor: '#2a3942',
                        border: '1px solid #374248',
                        color: '#d1d7db',
                        fontSize: '12px',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {obterIniciais(titulo)}
                    </div>

                    <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '6px',
                        }}
                      >
                        <span
                          style={{
                            fontSize: '13px',
                            fontWeight: 600,
                            color: '#e9edef',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {titulo}
                        </span>
                        <span
                          style={{
                            fontSize: '10px',
                            color: conv.naoLidas > 0 ? '#00a884' : '#8696a0',
                            flexShrink: 0,
                          }}
                        >
                          {formatarHora(conv.ultimaData)}
                        </span>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '6px',
                          marginTop: '3px',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            minWidth: 0,
                            flex: 1,
                            fontSize: '11.5px',
                            color: '#8696a0',
                          }}
                        >
                          {conv.ultimaDirecao === 'ENVIADA' && (
                            <CheckCheck size={13} style={{ color: '#53bdeb', flexShrink: 0 }} />
                          )}
                          <span
                            style={{
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              display: 'block',
                            }}
                          >
                            {conv.ultimaDirecao === 'ENVIADA' ? 'Você: ' : ''}
                            {conv.ultimaMensagem}
                          </span>
                        </div>

                        {conv.naoLidas > 0 && (
                          <span
                            style={{
                              minWidth: '18px',
                              height: '18px',
                              padding: '0 5px',
                              borderRadius: '999px',
                              backgroundColor: '#00a884',
                              color: '#111b21',
                              fontSize: '10px',
                              fontWeight: 700,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            {conv.naoLidas}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* COLUNA 2: CHAT ATIVO (DIREITA) */}
        <section
          style={{
            flex: 1,
            minWidth: 0,
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: '#0b141a',
            overflow: 'hidden',
          }}
        >
          {!conversaAtiva ? (
            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '32px',
                textAlign: 'center',
                gap: '10px',
              }}
            >
              <div
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '999px',
                  backgroundColor: '#202c33',
                  color: '#00a884',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <MessageCircle size={28} />
              </div>
              <p style={{ fontSize: '15px', fontWeight: 600, color: '#e9edef', margin: 0 }}>
                Selecione uma conversa ao lado ou clique em &ldquo;+ Nova&rdquo;
              </p>
              <p style={{ fontSize: '12px', color: '#8696a0', maxWidth: '340px', margin: 0 }}>
                Aqui você acompanha todas as mensagens enviadas e recebidas e responde direto pelo sistema.
              </p>
            </div>
          ) : (
            <>
              {/* Cabeçalho do contato aberto */}
              <header
                style={{
                  height: '58px',
                  backgroundColor: '#202c33',
                  padding: '0 16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  borderBottom: '1px solid #222e35',
                  flexShrink: 0,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '999px',
                      backgroundColor: '#2a3942',
                      color: '#e9edef',
                      fontSize: '12px',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {obterIniciais(
                      conversaAtiva.empresaNome ||
                        conversaAtiva.contatoNome ||
                        conversaAtiva.numero
                    )}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '14px',
                        fontWeight: 600,
                        color: '#e9edef',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {conversaAtiva.empresaNome ||
                        conversaAtiva.contatoNome ||
                        formatarTelefoneExibicao(conversaAtiva.numero)}
                    </div>
                    <div style={{ fontSize: '11px', color: '#8696a0' }}>
                      {formatarTelefoneExibicao(conversaAtiva.numero)}
                    </div>
                  </div>
                </div>

                {conectado === false && (
                  <Link
                    href="/minha-conta"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '6px 12px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: 700,
                      backgroundColor: '#00a884',
                      color: '#111b21',
                      textDecoration: 'none',
                      flexShrink: 0,
                    }}
                  >
                    <QrCode size={14} /> Conectar WhatsApp
                  </Link>
                )}
              </header>

              {erro && (
                <div
                  style={{
                    margin: '10px 16px 0',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    backgroundColor: 'rgba(127, 29, 29, 0.85)',
                    color: '#fecaca',
                    border: '1px solid rgba(220, 38, 38, 0.5)',
                    fontSize: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    flexShrink: 0,
                  }}
                >
                  <AlertCircle size={14} style={{ flexShrink: 0 }} />
                  <span>{erro}</span>
                </div>
              )}

              {/* Área das mensagens (rolável) */}
              <div
                style={{
                  flex: 1,
                  overflowY: 'auto',
                  padding: '16px 24px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  backgroundImage:
                    'radial-gradient(rgba(255, 255, 255, 0.04) 1px, transparent 0)',
                  backgroundSize: '22px 22px',
                }}
              >
                {carregandoMensagens ? (
                  <div style={{ textAlign: 'center', fontSize: '12px', color: '#8696a0', padding: '24px' }}>
                    Carregando mensagens...
                  </div>
                ) : mensagens.length === 0 ? (
                  <div style={{ textAlign: 'center', fontSize: '12px', color: '#8696a0', padding: '24px' }}>
                    Nenhuma mensagem nesta conversa ainda.
                  </div>
                ) : (
                  mensagens.map((msg) => {
                    const enviada = msg.direcao === 'ENVIADA';
                    return (
                      <div
                        key={msg._id}
                        style={{
                          display: 'flex',
                          justifyContent: enviada ? 'flex-end' : 'flex-start',
                        }}
                      >
                        <div
                          style={{
                            maxWidth: '72%',
                            borderRadius: '10px',
                            borderTopRightRadius: enviada ? '2px' : '10px',
                            borderTopLeftRadius: enviada ? '10px' : '2px',
                            padding: '8px 12px',
                            fontSize: '13px',
                            lineHeight: 1.45,
                            backgroundColor: enviada ? '#005c4b' : '#202c33',
                            color: '#e9edef',
                            boxShadow: '0 1px 1px rgba(0,0,0,0.2)',
                          }}
                        >
                          <p style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                            {msg.corpo}
                          </p>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'flex-end',
                              gap: '4px',
                              marginTop: '4px',
                              fontSize: '10px',
                              color: '#8696a0',
                            }}
                          >
                            <span>{formatarHora(msg.createdAt)}</span>
                            {enviada &&
                              (msg.status === 'ENVIADA' ? (
                                <CheckCheck size={13} style={{ color: '#53bdeb' }} />
                              ) : (
                                <Clock size={11} />
                              ))}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={fimMensagensRef} />
              </div>

              {/* Barra inferior para digitar e enviar */}
              <form
                onSubmit={handleEnviarMensagem}
                style={{
                  height: '60px',
                  backgroundColor: '#202c33',
                  padding: '0 14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  flexShrink: 0,
                }}
              >
                <input
                  type="text"
                  value={novoTexto}
                  onChange={(e) => setNovoTexto(e.target.value)}
                  placeholder="Digite uma mensagem para responder..."
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: '38px',
                    padding: '0 14px',
                    backgroundColor: '#2a3942',
                    borderRadius: '8px',
                    border: 'none',
                    outline: 'none',
                    color: '#e9edef',
                    fontSize: '13px',
                  }}
                />
                <button
                  type="submit"
                  disabled={enviando || !novoTexto.trim()}
                  title="Enviar"
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '999px',
                    border: 'none',
                    backgroundColor: '#00a884',
                    color: '#111b21',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: enviando || !novoTexto.trim() ? 'not-allowed' : 'pointer',
                    opacity: enviando || !novoTexto.trim() ? 0.45 : 1,
                    flexShrink: 0,
                  }}
                >
                  <Send size={16} />
                </button>
              </form>
            </>
          )}
        </section>
      </div>

      {/* MODAL PARA INICIAR NOVA CONVERSA */}
      {modalNovoAberto && (
        <div
          onClick={() => setModalNovoAberto(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            zIndex: 50,
          }}
        >
          <form
            onSubmit={handleIniciarNovaConversa}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '400px',
              backgroundColor: '#202c33',
              color: '#e9edef',
              borderRadius: '14px',
              border: '1px solid #2a3942',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '15px', fontWeight: 700 }}>Nova Conversa</span>
              <button
                type="button"
                onClick={() => setModalNovoAberto(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#8696a0',
                  cursor: 'pointer',
                }}
              >
                <X size={18} />
              </button>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', color: '#8696a0', marginBottom: '4px' }}>
                Telefone com DDD *
              </label>
              <input
                type="text"
                required
                value={novoNumeroDestino}
                onChange={(e) => setNovoNumeroDestino(e.target.value)}
                placeholder="Ex: 11999998888"
                style={{
                  width: '100%',
                  height: '36px',
                  padding: '0 12px',
                  borderRadius: '8px',
                  border: '1px solid #374248',
                  backgroundColor: '#111b21',
                  color: '#e9edef',
                  fontSize: '13px',
                  outline: 'none',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', color: '#8696a0', marginBottom: '4px' }}>
                Nome / Empresa (opcional)
              </label>
              <input
                type="text"
                value={novoNomeDestino}
                onChange={(e) => setNovoNomeDestino(e.target.value)}
                placeholder="Ex: Construtora Silva"
                style={{
                  width: '100%',
                  height: '36px',
                  padding: '0 12px',
                  borderRadius: '8px',
                  border: '1px solid #374248',
                  backgroundColor: '#111b21',
                  color: '#e9edef',
                  fontSize: '13px',
                  outline: 'none',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', color: '#8696a0', marginBottom: '4px' }}>
                Mensagem *
              </label>
              <textarea
                rows={3}
                required
                value={primeiraMensagem}
                onChange={(e) => setPrimeiraMensagem(e.target.value)}
                placeholder="Digite a mensagem..."
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1px solid #374248',
                  backgroundColor: '#111b21',
                  color: '#e9edef',
                  fontSize: '13px',
                  outline: 'none',
                  resize: 'none',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
              <button
                type="button"
                onClick={() => setModalNovoAberto(false)}
                style={{
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#2a3942',
                  color: '#e9edef',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={enviando}
                style={{
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#00a884',
                  color: '#111b21',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {enviando ? 'Enviando...' : 'Enviar Mensagem'}
              </button>
            </div>
          </form>
        </div>
      )}
    </Navbar>
  );
}