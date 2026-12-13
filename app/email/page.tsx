'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Mail,
  Send,
  RefreshCw,
  Search,
  Building2,
  Users,
  CheckSquare,
  Save,
  RotateCcw,
  ArrowRight,
  CheckCircle2,
  Clock,
  AlertCircle,
  Pause,
  Play,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import SistemaLayout from '../components/navbar';

interface LeadEmail {
  _id: string;
  cnpj: string;
  razaoSocial: string;
  nomeFantasia?: string;
  socios?: string;
  municipio?: string;
  uf?: string;
  email?: string;
  descricaoAtividadePrincipal?: string;
  statusProspeccao?: 'NOVO' | 'NO_PIPELINE' | 'DESCARTADO';
  mensagemEnviadaEm?: string;
}

const ITENS_POR_PAGINA = 20;
const ASSUNTO_PADRAO = 'Parceria e soluções para {empresa}';
const CORPO_PADRAO =
  'Olá {socio}, tudo bem?\n\nVi o cadastro de {empresa} ({cidade}) e preparei uma proposta rápida de como podemos ajudar na operação e presença digital do negócio.\n\nPodemos conversar essa semana?';

const STORAGE_ASSUNTO_KEY = 'gts_email_assunto_padrao_v1';
const STORAGE_CORPO_KEY = 'gts_email_corpo_padrao_v1';

function lerAssuntoSalvo(): string {
  if (typeof window === 'undefined') return ASSUNTO_PADRAO;
  try {
    const salvo = localStorage.getItem(STORAGE_ASSUNTO_KEY);
    return salvo && salvo.trim() ? salvo : ASSUNTO_PADRAO;
  } catch {
    return ASSUNTO_PADRAO;
  }
}

function lerCorpoSalvo(): string {
  if (typeof window === 'undefined') return CORPO_PADRAO;
  try {
    const salvo = localStorage.getItem(STORAGE_CORPO_KEY);
    return salvo && salvo.trim() ? salvo : CORPO_PADRAO;
  } catch {
    return CORPO_PADRAO;
  }
}

function gravarModeloLocal(assunto: string, corpo: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_ASSUNTO_KEY, assunto);
    localStorage.setItem(STORAGE_CORPO_KEY, corpo);
  } catch {
    // ignora erro de storage
  }
}

function formatarDataCurta(dataStr?: string): string {
  if (!dataStr) return '';
  const d = new Date(dataStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('pt-BR');
}

function extrairPrimeiroSocio(socios?: string): string {
  if (!socios) return 'responsável';
  const primeiroBloco = socios.split(',')[0].trim();
  const partes = primeiroBloco.split(' - ');
  return partes.length > 1 ? partes.slice(1).join(' - ').trim() : primeiroBloco;
}

function aplicarVariaveis(template: string, lead: LeadEmail): string {
  const empresa = lead.nomeFantasia || lead.razaoSocial || 'sua empresa';
  const razaoSocial = lead.razaoSocial || empresa;
  const socio = extrairPrimeiroSocio(lead.socios);
  const cidade = [lead.municipio, lead.uf].filter(Boolean).join(' - ') || 'sua região';
  const atividade = lead.descricaoAtividadePrincipal || 'seu segmento';

  return template
    .replace(/\{empresa\}/gi, empresa)
    .replace(/\{razaoSocial\}/gi, razaoSocial)
    .replace(/\{socio\}/gi, socio)
    .replace(/\{cidade\}/gi, cidade)
    .replace(/\{atividade\}/gi, atividade);
}

export default function EmailPage() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  const getAuthHeaders = useCallback((isJson = true): HeadersInit => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    const headers: Record<string, string> = {};
    if (isJson) headers['Content-Type'] = 'application/json';
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  }, []);

  const [leads, setLeads] = useState<LeadEmail[]>([]);
  const [totalNoBanco, setTotalNoBanco] = useState<number>(0);
  const [idsSelecionados, setIdsSelecionados] = useState<string[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [paginaAtual, setPaginaAtual] = useState<number>(1);

  // Filtros
  const [busca, setBusca] = useState('');
  const [ocultarPipeline, setOcultarPipeline] = useState(false);
  const [ocultarContatados, setOcultarContatados] = useState(false);

  // Editor de e-mail
  const [assunto, setAssunto] = useState(ASSUNTO_PADRAO);
  const [corpo, setCorpo] = useState(CORPO_PADRAO);
  const [intervaloSegundos, setIntervaloSegundos] = useState(3);
  const [enviarAoPipeline, setEnviarAoPipeline] = useState(true);
  const [modeloSalvoAviso, setModeloSalvoAviso] = useState(false);

  // Controle de disparo em lote e individual
  const [disparando, setDisparando] = useState(false);
  const [enviandoUnicoId, setEnviandoUnicoId] = useState<string | null>(null);
  const [pausado, setPausado] = useState(false);
  const pausadoRef = useRef(false);
  const [progressoAtual, setProgressoAtual] = useState(0);
  const [progressoTotal, setProgressoTotal] = useState(0);
  const [statusPorLead, setStatusPorLead] = useState<
    Record<string, 'ENVIADO' | 'ERRO' | 'PENDENTE'>
  >({});
  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);

  useEffect(() => {
    setAssunto(lerAssuntoSalvo());
    setCorpo(lerCorpoSalvo());
  }, []);

  const marcarLeadContatadoLocal = useCallback(
    (leadId: string, movidoPipeline: boolean) => {
      const agoraIso = new Date().toISOString();
      setLeads((prev) =>
        prev.map((item) =>
          item._id === leadId
            ? {
                ...item,
                mensagemEnviadaEm: item.mensagemEnviadaEm || agoraIso,
                statusProspeccao: movidoPipeline ? 'NO_PIPELINE' : item.statusProspeccao,
              }
            : item
        )
      );
    },
    []
  );

  const alternarPausa = () => {
    setPausado((prev) => {
      const proximo = !prev;
      pausadoRef.current = proximo;
      return proximo;
    });
  };

  const carregarTodosLeadsComEmail = useCallback(async () => {
    setCarregando(true);
    try {
      const acumulados: LeadEmail[] = [];
      let pagina = 1;
      let totalPaginas = 1;
      let totalReportado = 0;

      while (pagina <= totalPaginas) {
        const params = new URLSearchParams({
          page: String(pagina),
          limit: '5000',
          busca,
          ocultarPipeline: String(ocultarPipeline),
          apenasComEmail: 'true',
        });

        const res = await fetch(`${apiUrl}/api/leads?${params.toString()}`, {
          headers: getAuthHeaders(false),
        });

        if (res.status === 401 || res.status === 403) {
          window.location.href = '/';
          return;
        }

        if (!res.ok) {
          throw new Error(`Erro ${res.status} ao buscar leads.`);
        }

        const data = await res.json();
        const itensPagina: LeadEmail[] = Array.isArray(data.items) ? data.items : [];
        acumulados.push(...itensPagina);

        totalPaginas = Number(data?.pagination?.totalPages) || 1;
        totalReportado = Number(data?.pagination?.total) || acumulados.length;
        pagina += 1;
      }

      const mapaUnicos = new Map<string, LeadEmail>();
      for (const item of acumulados) {
        if (item?._id && typeof item.email === 'string' && item.email.includes('@')) {
          mapaUnicos.set(item._id, item);
        }
      }

      const listaFinal = Array.from(mapaUnicos.values());
      setLeads(listaFinal);
      setTotalNoBanco(Math.max(totalReportado, listaFinal.length));
      setPaginaAtual(1);
      setFeedback((prev) => (prev?.tipo === 'erro' ? null : prev));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao carregar leads com e-mail.';
      setFeedback({ tipo: 'erro', texto: msg });
    } finally {
      setCarregando(false);
    }
  }, [apiUrl, getAuthHeaders, busca, ocultarPipeline]);

  useEffect(() => {
    carregarTodosLeadsComEmail();
  }, [carregarTodosLeadsComEmail]);

  const leadsFiltrados = useMemo(() => {
    if (!ocultarContatados) return leads;
    return leads.filter((l) => !l.mensagemEnviadaEm);
  }, [leads, ocultarContatados]);

  const totalContatados = useMemo(
    () => leads.filter((l) => Boolean(l.mensagemEnviadaEm)).length,
    [leads]
  );

  const totalPaginas = useMemo(
    () => Math.max(1, Math.ceil(leadsFiltrados.length / ITENS_POR_PAGINA)),
    [leadsFiltrados.length]
  );

  useEffect(() => {
    if (paginaAtual > totalPaginas) {
      setPaginaAtual(totalPaginas);
    }
  }, [paginaAtual, totalPaginas]);

  const leadsDaPagina = useMemo(() => {
    const inicio = (paginaAtual - 1) * ITENS_POR_PAGINA;
    return leadsFiltrados.slice(inicio, inicio + ITENS_POR_PAGINA);
  }, [leadsFiltrados, paginaAtual]);

  const leadsSelecionados = useMemo(
    () => leadsFiltrados.filter((l) => idsSelecionados.includes(l._id)),
    [leadsFiltrados, idsSelecionados]
  );

  const todosDaPaginaSelecionados = useMemo(
    () =>
      leadsDaPagina.length > 0 &&
      leadsDaPagina.every((l) => idsSelecionados.includes(l._id)),
    [leadsDaPagina, idsSelecionados]
  );

  const todosDoSistemaSelecionados = useMemo(
    () =>
      leadsFiltrados.length > 0 &&
      leadsFiltrados.every((l) => idsSelecionados.includes(l._id)),
    [leadsFiltrados, idsSelecionados]
  );

  const resumoEnvio = useMemo(() => {
    let enviados = 0;
    let erros = 0;
    for (const id of idsSelecionados) {
      if (statusPorLead[id] === 'ENVIADO') enviados += 1;
      if (statusPorLead[id] === 'ERRO') erros += 1;
    }
    return { enviados, erros };
  }, [idsSelecionados, statusPorLead]);

  const previewLead = leadsSelecionados[0] || leadsDaPagina[0] || leadsFiltrados[0] || null;

  const assuntoPreview = useMemo(() => {
    if (!previewLead) return assunto;
    return aplicarVariaveis(assunto, previewLead);
  }, [assunto, previewLead]);

  const corpoPreview = useMemo(() => {
    if (!previewLead) return corpo;
    return aplicarVariaveis(corpo, previewLead);
  }, [corpo, previewLead]);

  const toggleLead = (id: string) => {
    setIdsSelecionados((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelecionarPagina = () => {
    const idsPagina = leadsDaPagina.map((l) => l._id);
    if (todosDaPaginaSelecionados) {
      setIdsSelecionados((prev) => prev.filter((id) => !idsPagina.includes(id)));
    } else {
      setIdsSelecionados((prev) => Array.from(new Set([...prev, ...idsPagina])));
    }
  };

  const toggleSelecionarTodosDoSistema = () => {
    if (todosDoSistemaSelecionados) {
      setIdsSelecionados([]);
    } else {
      setIdsSelecionados(leadsFiltrados.map((l) => l._id));
    }
  };

  const handleSalvarModelo = () => {
    const aLimpo = assunto.trim() || ASSUNTO_PADRAO;
    const cLimpo = corpo.trim() || CORPO_PADRAO;
    setAssunto(aLimpo);
    setCorpo(cLimpo);
    gravarModeloLocal(aLimpo, cLimpo);
    setModeloSalvoAviso(true);
  };

  const handleRestaurarPadrao = () => {
    setAssunto(ASSUNTO_PADRAO);
    setCorpo(CORPO_PADRAO);
    gravarModeloLocal(ASSUNTO_PADRAO, CORPO_PADRAO);
    setModeloSalvoAviso(true);
  };

  const enviarEmailParaUmLead = async (lead: LeadEmail) => {
    const assuntoFinal = aplicarVariaveis(assunto, lead);
    const corpoFinal = aplicarVariaveis(corpo, lead);

    const res = await fetch(`${apiUrl}/api/leads/emails/enviar`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({
        leadId: lead._id,
        para: lead.email,
        assunto: assuntoFinal,
        mensagem: corpoFinal,
        enviarPipeline: enviarAoPipeline,
        marcarContatado: true,
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.erro || errData.error || `HTTP ${res.status}`);
    }

    if (enviarAoPipeline) {
      await fetch(`${apiUrl}/api/leads/${lead._id}/enviar-pipeline`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ etapaInicial: 'Lead' }),
      }).catch(() => null);
    }

    marcarLeadContatadoLocal(lead._id, enviarAoPipeline);
  };

  const handleEnviarUnico = async (e: React.MouseEvent, lead: LeadEmail) => {
    e.stopPropagation();
    if (!assunto.trim() || !corpo.trim() || disparando || enviandoUnicoId) return;

    gravarModeloLocal(assunto.trim(), corpo.trim());
    setEnviandoUnicoId(lead._id);
    setFeedback(null);

    try {
      await enviarEmailParaUmLead(lead);
      setStatusPorLead((prev) => ({ ...prev, [lead._id]: 'ENVIADO' }));
      setFeedback({
        tipo: 'ok',
        texto: `E-mail enviado para ${lead.nomeFantasia || lead.razaoSocial} (${lead.email}) e marcado como contatado.`,
      });
    } catch (err: unknown) {
      setStatusPorLead((prev) => ({ ...prev, [lead._id]: 'ERRO' }));
      const msg = err instanceof Error ? err.message : 'Falha ao enviar e-mail.';
      setFeedback({ tipo: 'erro', texto: msg });
    } finally {
      setEnviandoUnicoId(null);
    }
  };

  const aguardarEnquantoPausado = async () => {
    while (pausadoRef.current) {
      await new Promise((r) => setTimeout(r, 250));
    }
  };

  const esperarComPausa = async (ms: number) => {
    const inicio = Date.now();
    while (Date.now() - inicio < ms) {
      await aguardarEnquantoPausado();
      await new Promise((r) => setTimeout(r, 150));
    }
  };

  const handleIniciarDisparo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (leadsSelecionados.length === 0 || !assunto.trim() || !corpo.trim()) return;

    gravarModeloLocal(assunto.trim(), corpo.trim());
    setDisparando(true);
    setPausado(false);
    pausadoRef.current = false;
    setFeedback(null);
    setProgressoAtual(0);
    setProgressoTotal(leadsSelecionados.length);

    const estadoInicial: Record<string, 'ENVIADO' | 'ERRO' | 'PENDENTE'> = {};
    for (const l of leadsSelecionados) {
      estadoInicial[l._id] = 'PENDENTE';
    }
    setStatusPorLead(estadoInicial);

    let okCount = 0;
    let errCount = 0;

    for (let i = 0; i < leadsSelecionados.length; i += 1) {
      await aguardarEnquantoPausado();

      const lead = leadsSelecionados[i];

      try {
        await enviarEmailParaUmLead(lead);
        okCount += 1;
        setStatusPorLead((prev) => ({ ...prev, [lead._id]: 'ENVIADO' }));
      } catch {
        errCount += 1;
        setStatusPorLead((prev) => ({ ...prev, [lead._id]: 'ERRO' }));
      }

      setProgressoAtual(i + 1);

      if (i < leadsSelecionados.length - 1) {
        const delayMs = Math.max(1, Number(intervaloSegundos) || 3) * 1000;
        await esperarComPausa(delayMs);
      }
    }

    setDisparando(false);
    setPausado(false);
    pausadoRef.current = false;
    setFeedback({
      tipo: errCount === 0 ? 'ok' : 'erro',
      texto: `Disparo finalizado: ${okCount} enviado(s) e ${errCount} falha(s).`,
    });
  };

  return (
    <SistemaLayout>
      <div className="w-full min-h-[calc(100vh-64px)] bg-slate-50 p-5 md:p-6">
        <div className="w-full space-y-5">
          {/* Card do Topo */}
          <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-2xs">
                <Mail size={20} />
              </div>
              <div>
                <h1 className="text-lg font-bold text-gray-950">Disparo Automático de E-mails</h1>
                <p className="text-xs text-gray-500">
                  Exibindo {ITENS_POR_PAGINA} leads por página de toda a base com e-mail cadastrado.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={carregarTodosLeadsComEmail}
              className="p-2.5 bg-white border border-gray-200 rounded-xl text-gray-600 hover:bg-gray-50 transition-colors cursor-pointer self-start sm:self-auto"
              title="Atualizar lista completa de e-mails"
            >
              <RefreshCw size={16} className={carregando ? 'animate-spin' : ''} />
            </button>
          </div>

          {/* Cards de Métricas */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                Leads com E-mail
              </div>
              <div className="text-2xl font-extrabold text-gray-950 mt-1">{leads.length}</div>
              <div className="text-xs text-gray-500 mt-0.5">
                Total encontrado no sistema: {totalNoBanco}
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">
                Já Contatados
              </div>
              <div className="text-2xl font-extrabold text-gray-950 mt-1">{totalContatados}</div>
              <div className="text-xs text-gray-500 mt-0.5">Com mensagem/e-mail registrado</div>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                Selecionados para Envio
              </div>
              <div className="text-2xl font-extrabold text-gray-950 mt-1">
                {idsSelecionados.length}
              </div>
              <div className="text-xs text-gray-500 mt-0.5">Na fila de disparo</div>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-2xs">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">
                Enviados no Lote
              </div>
              <div className="text-2xl font-extrabold text-gray-950 mt-1">
                {resumoEnvio.enviados}
              </div>
              <div className="text-xs text-gray-500 mt-0.5">Falhas: {resumoEnvio.erros}</div>
            </div>
          </div>

          {feedback && (
            <div
              className={`px-4 py-3 rounded-2xl text-xs font-medium border ${
                feedback.tipo === 'ok'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}
            >
              {feedback.texto}
            </div>
          )}

          {/* Dois Cards Principais Lado a Lado */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            {/* Card Esquerdo: Seleção de Leads com E-mail (20 por página) */}
            <div className="bg-white border border-gray-200 rounded-2xl shadow-2xs p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
                <label className="flex items-center gap-2 text-sm font-bold text-gray-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={todosDaPaginaSelecionados}
                    onChange={toggleSelecionarPagina}
                    className="rounded border-gray-300 text-blue-600 cursor-pointer"
                  />
                  <CheckSquare size={16} className="text-blue-600" />
                  <span>
                    Página {paginaAtual}/{totalPaginas} ({idsSelecionados.length} sel.)
                  </span>
                </label>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleSelecionarPagina}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-gray-100 hover:bg-gray-200 text-gray-800 transition-colors cursor-pointer"
                  >
                    {todosDaPaginaSelecionados
                      ? 'Desmarcar pág.'
                      : `Sel. página (${leadsDaPagina.length})`}
                  </button>

                  <button
                    type="button"
                    onClick={toggleSelecionarTodosDoSistema}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition-colors cursor-pointer"
                  >
                    {todosDoSistemaSelecionados
                      ? 'Desmarcar tudo'
                      : `Todos (${leadsFiltrados.length})`}
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="relative">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                  />
                  <input
                    type="text"
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="Buscar empresa, sócio ou e-mail..."
                    className="w-full pl-8 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-gray-700">
                    <input
                      type="checkbox"
                      checked={ocultarContatados}
                      onChange={(e) => {
                        setOcultarContatados(e.target.checked);
                        setPaginaAtual(1);
                      }}
                      className="rounded border-gray-300 text-emerald-600"
                    />
                    <span>Ocultar já contatados</span>
                  </label>

                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-gray-700">
                    <input
                      type="checkbox"
                      checked={ocultarPipeline}
                      onChange={(e) => setOcultarPipeline(e.target.checked)}
                      className="rounded border-gray-300 text-blue-600"
                    />
                    <span>Ocultar no Pipeline</span>
                  </label>
                </div>
              </div>

              {carregando ? (
                <div className="text-center py-10 text-xs text-gray-400">
                  Carregando todos os e-mails do sistema...
                </div>
              ) : leadsDaPagina.length === 0 ? (
                <div className="text-center py-10 text-xs text-gray-400">
                  Nenhuma empresa com e-mail encontrada para o filtro atual.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {leadsDaPagina.map((lead) => {
                    const selecionado = idsSelecionados.includes(lead._id);
                    const st = statusPorLead[lead._id];
                    const jaContatado = Boolean(lead.mensagemEnviadaEm) || st === 'ENVIADO';
                    const emPipeline = lead.statusProspeccao === 'NO_PIPELINE';
                    const dataContato = formatarDataCurta(lead.mensagemEnviadaEm);

                    return (
                      <div
                        key={lead._id}
                        onClick={() => toggleLead(lead._id)}
                        className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 cursor-pointer transition-all text-xs ${
                          selecionado
                            ? 'bg-blue-50/70 border-blue-300 shadow-2xs'
                            : 'bg-white border-gray-200 hover:bg-gray-50'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={selecionado}
                            onChange={() => toggleLead(lead._id)}
                            onClick={(e) => e.stopPropagation()}
                            className="mt-0.5 rounded border-gray-300 text-blue-600 cursor-pointer shrink-0"
                          />
                          <div className="min-w-0 space-y-0.5">
                            <div className="font-bold text-gray-900 flex items-center gap-1.5 truncate">
                              <Building2 size={13} className="text-blue-600 shrink-0" />
                              <span className="truncate">
                                {lead.nomeFantasia || lead.razaoSocial}
                              </span>
                            </div>
                            <div className="text-[11px] font-semibold text-blue-700 truncate">
                              {lead.email}
                            </div>
                            <div className="text-[11px] text-gray-500 flex items-center gap-1.5 truncate">
                              <Users size={11} className="text-gray-400 shrink-0" />
                              <span className="truncate">{extrairPrimeiroSocio(lead.socios)}</span>
                              {lead.municipio && (
                                <span className="shrink-0">
                                  • {lead.municipio}
                                  {lead.uf ? ` - ${lead.uf}` : ''}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          <div className="flex flex-wrap justify-end gap-1">
                            {emPipeline && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                Pipeline
                              </span>
                            )}

                            {st === 'ERRO' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                <AlertCircle size={11} /> Falha
                              </span>
                            ) : st === 'PENDENTE' && disparando ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                <Clock size={11} /> Fila
                              </span>
                            ) : jaContatado ? (
                              <span
                                title={
                                  dataContato
                                    ? `Contatado em ${dataContato}`
                                    : 'Já contatado'
                                }
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200"
                              >
                                <CheckCircle2 size={11} />
                                <span>
                                  Contatado{dataContato ? ` • ${dataContato}` : ''}
                                </span>
                              </span>
                            ) : null}
                          </div>

                          <button
                            type="button"
                            disabled={disparando || enviandoUnicoId === lead._id}
                            onClick={(e) => handleEnviarUnico(e, lead)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-gray-100 hover:bg-blue-600 text-gray-700 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Send size={11} />
                            <span>
                              {enviandoUnicoId === lead._id
                                ? 'Enviando...'
                                : jaContatado
                                  ? 'Reenviar'
                                  : 'Enviar'}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Controles de Paginação (20 em 20) */}
              {leadsFiltrados.length > 0 && (
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-gray-100 text-xs">
                  <span className="text-gray-500">
                    Mostrando {(paginaAtual - 1) * ITENS_POR_PAGINA + 1}–
                    {Math.min(paginaAtual * ITENS_POR_PAGINA, leadsFiltrados.length)} de{' '}
                    {leadsFiltrados.length}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={paginaAtual <= 1}
                      onClick={() => setPaginaAtual((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft size={14} />
                      <span>Anterior</span>
                    </button>

                    <span className="px-2.5 py-1 rounded-xl bg-blue-50 text-blue-700 font-bold">
                      {paginaAtual} / {totalPaginas}
                    </span>

                    <button
                      type="button"
                      disabled={paginaAtual >= totalPaginas}
                      onClick={() => setPaginaAtual((p) => Math.min(totalPaginas, p + 1))}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      <span>Próxima</span>
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Card Direito: Configuração, Prévia e Disparo */}
            <form
              onSubmit={handleIniciarDisparo}
              className="bg-white border border-gray-200 rounded-2xl shadow-2xs p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2 border-b border-gray-100 pb-3">
                <h2 className="text-sm font-bold text-gray-950">Configuração do Disparo</h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSalvarModelo}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold text-xs cursor-pointer"
                  >
                    <Save size={12} />
                    <span>Salvar modelo</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRestaurarPadrao}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-gray-500 hover:bg-gray-100 text-xs cursor-pointer"
                  >
                    <RotateCcw size={12} />
                    <span>Padrão</span>
                  </button>
                </div>
              </div>

              {modeloSalvoAviso && (
                <div className="text-xs font-semibold text-emerald-700">
                  Modelo salvo para próximos disparos.
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-gray-700">Assunto do E-mail *</label>
                <input
                  type="text"
                  required
                  value={assunto}
                  onChange={(e) => {
                    setAssunto(e.target.value);
                    setModeloSalvoAviso(false);
                  }}
                  className="w-full mt-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-xs"
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label className="text-xs font-semibold text-gray-700">Mensagem *</label>
                  <div className="flex flex-wrap items-center gap-1 text-[11px]">
                    {['{empresa}', '{socio}', '{cidade}', '{atividade}'].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => {
                          setCorpo((prev) => `${prev} ${tag}`);
                          setModeloSalvoAviso(false);
                        }}
                        className="px-2 py-0.5 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium cursor-pointer"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  rows={5}
                  required
                  value={corpo}
                  onChange={(e) => {
                    setCorpo(e.target.value);
                    setModeloSalvoAviso(false);
                  }}
                  className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-xs leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-700">
                    Intervalo entre e-mails (s)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={intervaloSegundos}
                    onChange={(e) => setIntervaloSegundos(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full mt-1 px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-xs"
                  />
                </div>

                <div className="flex items-end pb-1.5">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-gray-700">
                    <input
                      type="checkbox"
                      checked={enviarAoPipeline}
                      onChange={(e) => setEnviarAoPipeline(e.target.checked)}
                      className="rounded border-gray-300 text-blue-600"
                    />
                    <span>Mover para o Pipeline após envio</span>
                    <ArrowRight size={13} className="text-blue-600" />
                  </label>
                </div>
              </div>

              {/* Card Interno de Pré-visualização */}
              <div className="bg-gray-50 border border-gray-200 rounded-xl p-3.5 space-y-1 text-xs">
                <div className="text-[10px] font-bold uppercase text-gray-400">
                  Prévia {previewLead ? `(${previewLead.email})` : ''}
                </div>
                <div className="font-bold text-gray-900">Assunto: {assuntoPreview}</div>
                <p className="text-gray-700 whitespace-pre-line leading-relaxed pt-1 border-t border-gray-200/70">
                  {corpoPreview}
                </p>
              </div>

              {/* Progresso do Disparo */}
              {(disparando || progressoTotal > 0) && (
                <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between font-semibold text-gray-800">
                    <span>
                      Progresso: {progressoAtual} / {progressoTotal}
                    </span>
                    <span className="text-[11px] text-gray-600">
                      Enviados: {resumoEnvio.enviados} • Falhas: {resumoEnvio.erros}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-blue-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 transition-all"
                      style={{
                        width: `${
                          progressoTotal > 0
                            ? Math.min(100, Math.round((progressoAtual / progressoTotal) * 100))
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Botões de Controle */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                {disparando && (
                  <button
                    type="button"
                    onClick={alternarPausa}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white cursor-pointer"
                  >
                    {pausado ? <Play size={14} /> : <Pause size={14} />}
                    <span>{pausado ? 'Retomar' : 'Pausar'}</span>
                  </button>
                )}

                <button
                  type="submit"
                  disabled={disparando || leadsSelecionados.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-2xs cursor-pointer disabled:opacity-50"
                >
                  <Send size={14} />
                  <span>
                    {disparando
                      ? 'Disparando...'
                      : `Disparar para ${leadsSelecionados.length} lead(s)`}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </SistemaLayout>
  );
}