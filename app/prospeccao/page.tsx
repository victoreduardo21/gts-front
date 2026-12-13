'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Target,
  Upload,
  RefreshCw,
  Search,
  MessageCircle,
  ArrowRight,
  Building2,
  Phone,
  Users,
  FilterX,
  X,
  Eye,
  Mail,
  MapPin,
  Briefcase,
  FileSpreadsheet,
  Send,
  CheckSquare,
  Save,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';
import Navbar from '../components/navbar';

interface Lead {
  _id: string;
  cnpj: string;
  razaoSocial: string;
  nomeFantasia?: string;
  matrizFilial?: string;
  situacaoCadastral?: string;
  dataSituacaoCadastral?: string;
  motivoSituacaoCadastral?: string;
  logradouro?: string;
  numero?: string;
  complemento?: string;
  cep?: string;
  bairro?: string;
  municipio?: string;
  uf?: string;
  dataAbertura?: string;
  telefones?: string[];
  email?: string;
  capitalSocial?: number;
  situacaoEspecial?: string;
  codigoAtividadePrincipal?: string;
  descricaoAtividadePrincipal?: string;
  atividadesSecundarias?: string;
  descricaoAtividadesSecundarias?: string;
  socios?: string;
  porteEmpresa?: string;
  optanteMei?: string;
  optanteSimples?: string;
  loteImportacao?: string;
  statusProspeccao: 'NOVO' | 'NO_PIPELINE' | 'DESCARTADO';
  mensagemEnviadaEm?: string;
  observacaoContato?: string;
}

interface FiltrosResponse {
  atividades: string[];
  portes: string[];
  ufs: string[];
  municipios: string[];
  situacoes: string[];
  lotes: string[];
  optanteMeiOpcoes: string[];
  resumoStatus: {
    NOVO: number;
    NO_PIPELINE: number;
    DESCARTADO: number;
  };
  totalGeral: number;
}

interface Paginacao {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const MENSAGEM_PADRAO =
  'Olá! Tudo bem? Falo da GTS Conect. Vi o cadastro de *{empresa}* e gostaria de trocar uma rápida ideia sobre como podemos ajudar.';
const STORAGE_MENSAGEM_LOTE_KEY = 'gts_prospeccao_mensagem_lote_v1';

function lerMensagemSalva(): string {
  if (typeof window === 'undefined') return MENSAGEM_PADRAO;
  try {
    const salva = localStorage.getItem(STORAGE_MENSAGEM_LOTE_KEY);
    return salva && salva.trim() ? salva : MENSAGEM_PADRAO;
  } catch {
    return MENSAGEM_PADRAO;
  }
}

function gravarMensagemSalva(texto: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_MENSAGEM_LOTE_KEY, texto);
  } catch {
    // ignora erro de storage
  }
}

function formatarCnpj(cnpj: string) {
  const digits = (cnpj || '').replace(/\D/g, '').padStart(14, '0');
  return digits.replace(
    /^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,
    '$1.$2.$3/$4-$5'
  );
}

function formatarCep(cep?: string) {
  const digits = (cep || '').replace(/\D/g, '');
  if (digits.length === 8) {
    return digits.replace(/^(\d{5})(\d{3})$/, '$1-$2');
  }
  return cep || '—';
}

function formatarTelefone(tel: string) {
  const digits = (tel || '').replace(/\D/g, '');
  if (digits.length === 11) {
    return digits.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
  }
  if (digits.length === 10) {
    return digits.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3');
  }
  return tel;
}

function normalizarTelefoneZap(tel?: string): string {
  const digitos = (tel || '').replace(/\D/g, '');
  if (!digitos) return '';
  if (!digitos.startsWith('55') && (digitos.length === 10 || digitos.length === 11)) {
    return `55${digitos}`;
  }
  return digitos;
}

function obterPrimeiroTelefoneZap(lead: Lead): string {
  if (!Array.isArray(lead.telefones)) return '';
  for (const tel of lead.telefones) {
    const normalizado = normalizarTelefoneZap(tel);
    if (normalizado.length >= 12) return normalizado;
  }
  return '';
}

function formatarData(dataStr?: string) {
  if (!dataStr) return '—';
  const d = new Date(dataStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR');
}

function formatarMoeda(valor?: number) {
  return (Number(valor) || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function extrairPrimeiroSocio(socios?: string) {
  if (!socios) return '—';
  const primeiroBloco = socios.split(',')[0].trim();
  const partes = primeiroBloco.split(' - ');
  return partes.length > 1 ? partes.slice(1).join(' - ').trim() : primeiroBloco;
}

function montarMensagemPersonalizada(template: string, lead: Lead) {
  const empresa = lead.nomeFantasia || lead.razaoSocial || 'sua empresa';
  const razaoSocial = lead.razaoSocial || empresa;
  const socio = extrairPrimeiroSocio(lead.socios);
  const cidade = [lead.municipio, lead.uf].filter(Boolean).join(' - ') || 'sua região';

  return template
    .replace(/\{empresa\}/gi, empresa)
    .replace(/\{razaoSocial\}/gi, razaoSocial)
    .replace(/\{socio\}/gi, socio === '—' ? '' : socio)
    .replace(/\{cidade\}/gi, cidade)
    .trim();
}

async function parseRespostaSegura<T>(res: Response): Promise<T> {
  const rawText = await res.text();
  if (!rawText) {
    return {} as T;
  }
  try {
    return JSON.parse(rawText) as T;
  } catch {
    throw new Error(
      `O servidor respondeu com formato inválido (HTTP ${res.status}). Verifique se o back-end está ativo e se NEXT_PUBLIC_API_URL está configurado corretamente.`
    );
  }
}

export default function ProspeccaoPage() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  const getAuthHeaders = useCallback((isJson = true): HeadersInit => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    const headers: Record<string, string> = {};
    if (isJson) headers['Content-Type'] = 'application/json';
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  }, []);

  const [leads, setLeads] = useState<Lead[]>([]);
  const [leadSelecionado, setLeadSelecionado] = useState<Lead | null>(null);
  const [idsSelecionados, setIdsSelecionados] = useState<string[]>([]);

  // Modal de envio de mensagem em lote
  const [modalMensagemAberto, setModalMensagemAberto] = useState(false);
  const [textoMensagemLote, setTextoMensagemLote] = useState<string>(MENSAGEM_PADRAO);
  const [mensagemSalvaAviso, setMensagemSalvaAviso] = useState(false);
  const [enviarAoPipelineJunto, setEnviarAoPipelineJunto] = useState(false);
  const [enviandoLoteZap, setEnviandoLoteZap] = useState(false);
  const [enviandoLotePipeline, setEnviandoLotePipeline] = useState(false);

  useEffect(() => {
    setTextoMensagemLote(lerMensagemSalva());
  }, []);

  const [filtrosOpcoes, setFiltrosOpcoes] = useState<FiltrosResponse>({
    atividades: [],
    portes: [],
    ufs: [],
    municipios: [],
    situacoes: [],
    lotes: [],
    optanteMeiOpcoes: ['Sim', 'Não'],
    resumoStatus: { NOVO: 0, NO_PIPELINE: 0, DESCARTADO: 0 },
    totalGeral: 0,
  });

  // Filtros
  const [busca, setBusca] = useState('');
  const [atividade, setAtividade] = useState('TODAS');
  const [mei, setMei] = useState('TODOS');
  const [porte, setPorte] = useState('TODOS');
  const [uf, setUf] = useState('TODAS');
  const [status, setStatus] = useState('TODOS');
  const [ocultarPipeline, setOcultarPipeline] = useState(false);
  const [ocultarContatados, setOcultarContatados] = useState(false);
  const [apenasComTelefone, setApenasComTelefone] = useState(false);
  const [page, setPage] = useState(1);

  const [paginacao, setPaginacao] = useState<Paginacao>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  const [carregando, setCarregando] = useState(true);
  const [importando, setImportando] = useState(false);
  const [enviandoId, setEnviandoId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null);

  const marcarLeadComoContatadoLocal = useCallback((leadId: string) => {
    const agoraIso = new Date().toISOString();
    setLeads((prev) =>
      prev.map((item) =>
        item._id === leadId
          ? { ...item, mensagemEnviadaEm: item.mensagemEnviadaEm || agoraIso }
          : item
      )
    );
    setLeadSelecionado((atual) =>
      atual && atual._id === leadId
        ? { ...atual, mensagemEnviadaEm: atual.mensagemEnviadaEm || agoraIso }
        : atual
    );
  }, []);

  const carregarFiltros = useCallback(async () => {
    try {
      const res = await fetch(`${apiUrl}/api/leads/filtros`, {
        headers: getAuthHeaders(false),
      });
      if (res.status === 401 || res.status === 403) {
        window.location.href = '/';
        return;
      }
      if (!res.ok) return;
      const data = await parseRespostaSegura<FiltrosResponse>(res);
      setFiltrosOpcoes({
        atividades: data.atividades || [],
        portes: data.portes || [],
        ufs: data.ufs || [],
        municipios: data.municipios || [],
        situacoes: data.situacoes || [],
        lotes: data.lotes || [],
        optanteMeiOpcoes: data.optanteMeiOpcoes || ['Sim', 'Não'],
        resumoStatus: data.resumoStatus || { NOVO: 0, NO_PIPELINE: 0, DESCARTADO: 0 },
        totalGeral: data.totalGeral || 0,
      });
    } catch {
      // Sem dados ainda
    }
  }, [apiUrl, getAuthHeaders]);

  const carregarLeads = useCallback(async () => {
    setCarregando(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
        busca,
        atividade,
        mei,
        porte,
        uf,
        status,
        ocultarPipeline: String(ocultarPipeline),
        ocultarContatados: String(ocultarContatados),
        apenasComTelefone: String(apenasComTelefone),
      });

      const res = await fetch(`${apiUrl}/api/leads?${params.toString()}`, {
        headers: getAuthHeaders(false),
      });

      if (res.status === 401 || res.status === 403) {
        window.location.href = '/';
        return;
      }

      if (res.status === 404) {
        setLeads([]);
        setPaginacao({ page: 1, limit: 20, total: 0, totalPages: 1 });
        setFeedback((prev) => (prev?.tipo === 'erro' ? null : prev));
        return;
      }

      const data = await parseRespostaSegura<{
        items?: Lead[];
        pagination?: Paginacao;
        erro?: string;
        error?: string;
      }>(res);

      if (!res.ok) {
        throw new Error(data.erro || data.error || `Erro ${res.status} ao carregar leads.`);
      }

      const itensCarregados = data.items || [];
      setLeads(itensCarregados);
      if (data.pagination) {
        setPaginacao(data.pagination);
      }
      setLeadSelecionado((atual) => {
        if (!atual) return null;
        return itensCarregados.find((item) => item._id === atual._id) || atual;
      });
      setFeedback((prev) => (prev?.tipo === 'erro' ? null : prev));
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message !== 'Failed to fetch'
          ? err.message
          : 'Erro ao conectar com o servidor.';
      setFeedback({ tipo: 'erro', texto: msg });
    } finally {
      setCarregando(false);
    }
  }, [
    apiUrl,
    getAuthHeaders,
    page,
    busca,
    atividade,
    mei,
    porte,
    uf,
    status,
    ocultarPipeline,
    ocultarContatados,
    apenasComTelefone,
  ]);

  useEffect(() => {
    carregarFiltros();
  }, [carregarFiltros]);

  useEffect(() => {
    carregarLeads();
  }, [carregarLeads]);

  const leadsVisiveis = useMemo(() => {
    if (!ocultarContatados) return leads;
    return leads.filter((l) => !l.mensagemEnviadaEm);
  }, [leads, ocultarContatados]);

  const todosDaPaginaSelecionados = useMemo(() => {
    if (leadsVisiveis.length === 0) return false;
    return leadsVisiveis.every((lead) => idsSelecionados.includes(lead._id));
  }, [leadsVisiveis, idsSelecionados]);

  const leadsSelecionadosObj = useMemo(() => {
    return leads.filter((lead) => idsSelecionados.includes(lead._id));
  }, [leads, idsSelecionados]);

  const selecionadosComTelefone = useMemo(() => {
    return leadsSelecionadosObj.filter((lead) => Boolean(obterPrimeiroTelefoneZap(lead)));
  }, [leadsSelecionadosObj]);

  const toggleSelecionarLead = (id: string) => {
    setIdsSelecionados((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelecionarTodosPagina = () => {
    if (todosDaPaginaSelecionados) {
      const idsPagina = new Set(leadsVisiveis.map((l) => l._id));
      setIdsSelecionados((prev) => prev.filter((id) => !idsPagina.has(id)));
    } else {
      setIdsSelecionados((prev) =>
        Array.from(new Set([...prev, ...leadsVisiveis.map((l) => l._id)]))
      );
    }
  };

  const handleImportPlanilha = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportando(true);
    setFeedback(null);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch(`${apiUrl}/api/leads/import`, {
        method: 'POST',
        headers: getAuthHeaders(false),
        body: formData,
      });

      if (res.status === 401 || res.status === 403) {
        window.location.href = '/';
        return;
      }

      const data = await parseRespostaSegura<{
        inseridos?: number;
        atualizados?: number;
        erro?: string;
        error?: string;
      }>(res);

      if (!res.ok) {
        throw new Error(data.erro || data.error || `Erro ${res.status} ao importar planilha.`);
      }

      setFeedback({
        tipo: 'ok',
        texto: `Importação concluída: ${data.inseridos ?? 0} novos leads e ${data.atualizados ?? 0} atualizados.`,
      });
      setPage(1);
      await Promise.all([carregarFiltros(), carregarLeads()]);
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message !== 'Failed to fetch'
          ? err.message
          : 'Erro ao importar planilha.';
      setFeedback({ tipo: 'erro', texto: msg });
    } finally {
      setImportando(false);
      e.target.value = '';
    }
  };

  // Disparo automático individual pelo sistema (sem abrir wa.me manualmente)
  const enviarZapIndividualSistema = async (lead: Lead, template?: string) => {
    const telefoneZap = obterPrimeiroTelefoneZap(lead);
    if (!telefoneZap) {
      throw new Error('Lead sem telefone válido para WhatsApp.');
    }

    const mensagemFinal = montarMensagemPersonalizada(template || textoMensagemLote, lead);
    const endpointsCandidatos = [
      `${apiUrl}/api/leads/${lead._id}/whatsapp`,
      `${apiUrl}/api/leads/${lead._id}/enviar-whatsapp`,
      `${apiUrl}/api/whatsapp/enviar`,
    ];

    let ultimoErro = 'Não foi possível enviar a mensagem pelo WhatsApp.';

    for (const endpoint of endpointsCandidatos) {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          leadId: lead._id,
          telefone: telefoneZap,
          numero: telefoneZap,
          mensagem: mensagemFinal,
          marcarContatado: true,
        }),
      });

      if (res.status === 401 || res.status === 403) {
        window.location.href = '/';
        return { redirecionado: true };
      }

      if (res.status === 404) {
        continue;
      }

      const data = await parseRespostaSegura<{ erro?: string; error?: string; lead?: Lead }>(res);
      if (!res.ok) {
        ultimoErro = data.erro || data.error || `Erro HTTP ${res.status}`;
        continue;
      }

      marcarLeadComoContatadoLocal(lead._id);
      return { redirecionado: false, leadAtualizado: data.lead };
    }

    throw new Error(ultimoErro);
  };

  const handleEnviarZapDireto = async (lead: Lead) => {
    setEnviandoId(lead._id);
    setFeedback(null);

    try {
      const res = await enviarZapIndividualSistema(lead, textoMensagemLote);
      if (res?.redirecionado) return;

      setFeedback({
        tipo: 'ok',
        texto: `Mensagem enviada automaticamente para ${lead.nomeFantasia || lead.razaoSocial} e marcada como contatada.`,
      });
      await carregarLeads();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao enviar mensagem no WhatsApp.';
      setFeedback({ tipo: 'erro', texto: msg });
    } finally {
      setEnviandoId(null);
    }
  };

  const handleEnviarPipeline = async (lead: Lead, enviarZapTambem = false) => {
    setEnviandoId(lead._id);
    setFeedback(null);

    try {
      if (enviarZapTambem) {
        const zapRes = await enviarZapIndividualSistema(lead, textoMensagemLote);
        if (zapRes?.redirecionado) return;
      }

      const res = await fetch(`${apiUrl}/api/leads/${lead._id}/enviar-pipeline`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          etapaInicial: 'Lead',
        }),
      });

      if (res.status === 401 || res.status === 403) {
        window.location.href = '/';
        return;
      }

      const data = await parseRespostaSegura<{ erro?: string; error?: string; lead?: Lead }>(res);
      if (!res.ok) {
        throw new Error(data.erro || data.error || 'Erro ao enviar para o pipeline.');
      }

      if (data.lead) {
        setLeadSelecionado((atual) => (atual && atual._id === data.lead?._id ? data.lead : atual));
      }

      setFeedback({
        tipo: 'ok',
        texto: enviarZapTambem
          ? `Mensagem enviada e ${lead.nomeFantasia || lead.razaoSocial} enviado para o Pipeline.`
          : `${lead.nomeFantasia || lead.razaoSocial} enviado para o Pipeline.`,
      });

      await Promise.all([carregarFiltros(), carregarLeads()]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao enviar para o pipeline.';
      setFeedback({ tipo: 'erro', texto: msg });
    } finally {
      setEnviandoId(null);
    }
  };

  const enviarIdsParaPipeline = async (ids: string[]) => {
    const res = await fetch(`${apiUrl}/api/leads/lote/enviar-pipeline`, {
      method: 'POST',
      headers: getAuthHeaders(true),
      body: JSON.stringify({
        leadIds: ids,
        etapaInicial: 'Lead',
      }),
    });

    if (res.status === 401 || res.status === 403) {
      window.location.href = '/';
      return { enviados: 0, falhas: 0, redirecionado: true };
    }

    if (res.status === 404) {
      let enviadosFallback = 0;
      let falhasFallback = 0;
      let ultimoErro = '';

      for (const id of ids) {
        const itemRes = await fetch(`${apiUrl}/api/leads/${id}/enviar-pipeline`, {
          method: 'POST',
          headers: getAuthHeaders(true),
          body: JSON.stringify({ etapaInicial: 'Lead' }),
        });

        if (itemRes.status === 401 || itemRes.status === 403) {
          window.location.href = '/';
          return { enviados: 0, falhas: 0, redirecionado: true };
        }

        const itemData = await parseRespostaSegura<{ erro?: string; error?: string }>(itemRes);
        if (!itemRes.ok) {
          falhasFallback += 1;
          ultimoErro = itemData.erro || itemData.error || `Erro HTTP ${itemRes.status}`;
          continue;
        }

        enviadosFallback += 1;
      }

      if (enviadosFallback === 0) {
        throw new Error(ultimoErro || 'Nenhum lead pôde ser enviado para o pipeline.');
      }

      return { enviados: enviadosFallback, falhas: falhasFallback, redirecionado: false };
    }

    const data = await parseRespostaSegura<{
      enviados?: number;
      falhas?: number;
      erro?: string;
      error?: string;
    }>(res);

    if (!res.ok) {
      throw new Error(data.erro || data.error || 'Erro ao enviar lote para o pipeline.');
    }

    return {
      enviados: data.enviados ?? ids.length,
      falhas: data.falhas ?? 0,
      redirecionado: false,
    };
  };

  const handleEnviarLotePipeline = async () => {
    if (idsSelecionados.length === 0) return;

    setEnviandoLotePipeline(true);
    setFeedback(null);

    try {
      const resultado = await enviarIdsParaPipeline(idsSelecionados);
      if (resultado.redirecionado) return;

      const avisoFalhas = resultado.falhas ? ` (${resultado.falhas} não puderam ser processadas)` : '';

      setFeedback({
        tipo: 'ok',
        texto: `${resultado.enviados} empresa(s) enviada(s) para o Pipeline${avisoFalhas}.`,
      });
      setIdsSelecionados([]);
      await Promise.all([carregarFiltros(), carregarLeads()]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao enviar lote para o pipeline.';
      setFeedback({ tipo: 'erro', texto: msg });
    } finally {
      setEnviandoLotePipeline(false);
    }
  };

  const abrirModalMensagemLote = () => {
    if (idsSelecionados.length === 0) return;
    setTextoMensagemLote(lerMensagemSalva());
    setMensagemSalvaAviso(false);
    setFeedback(null);
    setModalMensagemAberto(true);
  };

  const handleSalvarModeloMensagem = () => {
    const limpo = textoMensagemLote.trim();
    if (!limpo) return;
    setTextoMensagemLote(limpo);
    gravarMensagemSalva(limpo);
    setMensagemSalvaAviso(true);
  };

  const handleRestaurarMensagemPadrao = () => {
    setTextoMensagemLote(MENSAGEM_PADRAO);
    gravarMensagemSalva(MENSAGEM_PADRAO);
    setMensagemSalvaAviso(true);
  };

  const handleConfirmarEnvioMensagemLote = async (e: React.FormEvent) => {
    e.preventDefault();
    const mensagemLimpa = textoMensagemLote.trim();
    if (!mensagemLimpa || idsSelecionados.length === 0) return;

    gravarMensagemSalva(mensagemLimpa);
    setEnviandoLoteZap(true);
    setFeedback(null);

    try {
      const itensPreparados = leadsSelecionadosObj.map((lead) => ({
        leadId: lead._id,
        telefone: obterPrimeiroTelefoneZap(lead),
        mensagem: montarMensagemPersonalizada(mensagemLimpa, lead),
      }));

      const res = await fetch(`${apiUrl}/api/leads/lote/whatsapp`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          leadIds: idsSelecionados,
          itens: itensPreparados,
          mensagem: mensagemLimpa,
          enviarPipeline: enviarAoPipelineJunto,
        }),
      });

      if (res.status === 401 || res.status === 403) {
        window.location.href = '/';
        return;
      }

      let enviadosCount = 0;
      let semTelefoneCount = 0;

      if (res.status === 404) {
        // Fallback automático: dispara um a um pelo sistema se a rota de lote ainda não existir
        for (const lead of leadsSelecionadosObj) {
          if (!obterPrimeiroTelefoneZap(lead)) {
            semTelefoneCount += 1;
            continue;
          }
          try {
            const singleRes = await enviarZapIndividualSistema(lead, mensagemLimpa);
            if (singleRes?.redirecionado) return;
            enviadosCount += 1;
          } catch {
            // continua tentando os demais
          }
        }
        if (enviadosCount === 0 && semTelefoneCount < leadsSelecionadosObj.length) {
          throw new Error(
            'Nenhuma mensagem foi enviada pelo sistema. Verifique se a sessão do WhatsApp está ativa no servidor.'
          );
        }
      } else {
        const data = await parseRespostaSegura<{
          enviados?: number;
          semTelefone?: number;
          erro?: string;
          error?: string;
        }>(res);

        if (!res.ok) {
          throw new Error(data.erro || data.error || 'Erro ao disparar mensagens em lote.');
        }

        enviadosCount = data.enviados ?? selecionadosComTelefone.length;
        semTelefoneCount =
          data.semTelefone ?? Math.max(0, idsSelecionados.length - selecionadosComTelefone.length);
      }

      selecionadosComTelefone.forEach((lead) => marcarLeadComoContatadoLocal(lead._id));

      let extraPipelineMsg = '';
      if (enviarAoPipelineJunto) {
        const pipeRes = await enviarIdsParaPipeline(idsSelecionados);
        if (pipeRes.redirecionado) return;
        extraPipelineMsg = ` e ${pipeRes.enviados} enviada(s) para o Pipeline`;
      }

      setModalMensagemAberto(false);
      setIdsSelecionados([]);
      setFeedback({
        tipo: 'ok',
        texto: `Enviado automaticamente para ${enviadosCount} contato(s)${
          semTelefoneCount ? ` (${semTelefoneCount} sem telefone)` : ''
        }${extraPipelineMsg}.`,
      });
      await Promise.all([carregarFiltros(), carregarLeads()]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao disparar mensagens em lote.';
      setFeedback({ tipo: 'erro', texto: msg });
    } finally {
      setEnviandoLoteZap(false);
    }
  };

  const limparFiltros = () => {
    setBusca('');
    setAtividade('TODAS');
    setMei('TODOS');
    setPorte('TODOS');
    setUf('TODAS');
    setStatus('TODOS');
    setOcultarPipeline(false);
    setOcultarContatados(false);
    setApenasComTelefone(false);
    setPage(1);
  };

  const enderecoCompleto = (lead: Lead) => {
    const linhaRua = [lead.logradouro, lead.numero, lead.complemento]
      .filter(Boolean)
      .join(', ');
    const linhaBairroCidade = [lead.bairro, lead.municipio, lead.uf]
      .filter(Boolean)
      .join(' - ');
    const cepTexto = lead.cep ? `CEP: ${formatarCep(lead.cep)}` : '';
    const partes = [linhaRua, linhaBairroCidade, cepTexto].filter(Boolean);
    return partes.length > 0 ? partes.join(' • ') : '—';
  };

  const exemploPreview = useMemo(() => {
    const baseLead = leadsSelecionadosObj[0] || leads[0];
    if (!baseLead) return textoMensagemLote;
    return montarMensagemPersonalizada(textoMensagemLote, baseLead);
  }, [textoMensagemLote, leadsSelecionadosObj, leads]);

  return (
    <Navbar>
      <div className="w-full min-h-screen bg-gray-50 p-6 md:p-8">
        <div className="max-w-full mx-auto space-y-6">
          {/* Cabeçalho */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-gray-200 pb-5">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-md shadow-blue-500/10">
                <Target size={24} />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-950">Base de Prospecção</h1>
                <p className="text-xs text-gray-500">
                  Dispare mensagens automaticamente em lote ou individualmente e acompanhe quem já foi contatado.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  carregarFiltros();
                  carregarLeads();
                }}
                className="p-2.5 bg-white border border-gray-200 rounded-xl text-gray-600 hover:bg-gray-50 transition-colors shadow-sm cursor-pointer"
                title="Atualizar Base"
              >
                <RefreshCw size={16} className={carregando ? 'animate-spin' : ''} />
              </button>

              <label className="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all shadow-md shadow-blue-500/10 active:scale-95 cursor-pointer">
                <Upload size={16} />
                <span>{importando ? 'Importando...' : 'Importar Planilha (.xlsx)'}</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleImportPlanilha}
                  disabled={importando}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Feedback */}
          {feedback && (
            <div
              className={`px-4 py-3 rounded-xl text-xs sm:text-sm font-medium border ${
                feedback.tipo === 'ok'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}
            >
              {feedback.texto}
            </div>
          )}

          {/* Barra de Ações em Lote quando há itens selecionados */}
          {idsSelecionados.length > 0 && (
            <div className="bg-white border border-blue-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-gray-900">
                <CheckSquare size={17} className="text-blue-600 shrink-0" />
                <span>{idsSelecionados.length} empresa(s) selecionada(s)</span>
                <span className="text-xs font-medium text-gray-500">
                  ({selecionadosComTelefone.length} com telefone)
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIdsSelecionados([])}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Limpar seleção
                </button>

                <button
                  type="button"
                  onClick={abrirModalMensagemLote}
                  disabled={enviandoLoteZap || enviandoLotePipeline}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Send size={13} className="shrink-0" />
                  <span>Enviar Mensagem</span>
                </button>

                <button
                  type="button"
                  onClick={handleEnviarLotePipeline}
                  disabled={enviandoLotePipeline || enviandoLoteZap}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <span>
                    {enviandoLotePipeline ? 'Enviando...' : 'Enviar para o Pipeline'}
                  </span>
                  <ArrowRight size={13} className="shrink-0" />
                </button>
              </div>
            </div>
          )}

          {/* Cards de Resumo */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                Total na Base
              </span>
              <p className="text-2xl font-extrabold text-gray-950 mt-1">
                {filtrosOpcoes.totalGeral.toLocaleString('pt-BR')}
              </p>
              <span className="text-xs text-gray-500">Empresas importadas</span>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600">
                Aguardando Contato (Novos)
              </span>
              <p className="text-2xl font-extrabold text-gray-950 mt-1">
                {filtrosOpcoes.resumoStatus.NOVO.toLocaleString('pt-BR')}
              </p>
              <span className="text-xs text-gray-500">Ainda não enviados ao funil</span>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                No Pipeline
              </span>
              <p className="text-2xl font-extrabold text-gray-950 mt-1">
                {filtrosOpcoes.resumoStatus.NO_PIPELINE.toLocaleString('pt-BR')}
              </p>
              <span className="text-xs text-gray-500">Em acompanhamento / conversa</span>
            </div>
          </div>

          {/* Filtros Dinâmicos */}
          <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="relative sm:col-span-2 lg:col-span-1">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  type="text"
                  value={busca}
                  onChange={(e) => {
                    setBusca(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Empresa, sócio, CNPJ ou fone..."
                  className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm"
                />
              </div>

              <select
                value={atividade}
                onChange={(e) => {
                  setAtividade(e.target.value);
                  setPage(1);
                }}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm"
              >
                <option value="TODAS">Atividade: Todas</option>
                {filtrosOpcoes.atividades.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>

              <select
                value={mei}
                onChange={(e) => {
                  setMei(e.target.value);
                  setPage(1);
                }}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm"
              >
                <option value="TODOS">Optante MEI: Todos</option>
                {filtrosOpcoes.optanteMeiOpcoes.map((opt) => (
                  <option key={opt} value={opt}>
                    MEI: {opt}
                  </option>
                ))}
              </select>

              <select
                value={porte}
                onChange={(e) => {
                  setPorte(e.target.value);
                  setPage(1);
                }}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm"
              >
                <option value="TODOS">Porte: Todos</option>
                {filtrosOpcoes.portes.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <select
                value={uf}
                onChange={(e) => {
                  setUf(e.target.value);
                  setPage(1);
                }}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-xs sm:text-sm"
              >
                <option value="TODAS">UF: Todas</option>
                {filtrosOpcoes.ufs.map((estado) => (
                  <option key={estado} value={estado}>
                    {estado}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100 text-xs sm:text-sm">
              <div className="flex flex-wrap items-center gap-4">
                <select
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setPage(1);
                  }}
                  className="px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white text-xs font-medium"
                >
                  <option value="TODOS">Status: Todos</option>
                  <option value="NOVO">Novo (Sem contato)</option>
                  <option value="NO_PIPELINE">Enviado ao Pipeline</option>
                  <option value="DESCARTADO">Descartado</option>
                </select>

                <label className="inline-flex items-center gap-2 cursor-pointer text-gray-700 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={ocultarContatados}
                    onChange={(e) => {
                      setOcultarContatados(e.target.checked);
                      setPage(1);
                    }}
                    className="rounded border-gray-300 text-emerald-600"
                  />
                  <span>Ocultar quem já foi contatado</span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer text-gray-700 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={ocultarPipeline}
                    onChange={(e) => {
                      setOcultarPipeline(e.target.checked);
                      setPage(1);
                    }}
                    className="rounded border-gray-300 text-blue-600"
                  />
                  <span>Ocultar quem já foi para o Pipeline</span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer text-gray-700 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={apenasComTelefone}
                    onChange={(e) => {
                      setApenasComTelefone(e.target.checked);
                      setPage(1);
                    }}
                    className="rounded border-gray-300 text-blue-600"
                  />
                  <span>Apenas com telefone</span>
                </label>
              </div>

              <button
                type="button"
                onClick={limparFiltros}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-gray-800 cursor-pointer"
              >
                <FilterX size={14} />
                <span>Limpar filtros</span>
              </button>
            </div>
          </div>

          {/* Tabela / Lista de Leads */}
          <div className="bg-white border border-gray-200 rounded-2xl shadow-xs overflow-hidden">
            {carregando ? (
              <div className="text-center py-12 text-xs text-gray-400 font-medium">
                Buscando empresas na base de prospecção...
              </div>
            ) : leadsVisiveis.length === 0 ? (
              <div className="text-center py-12 text-xs text-gray-400 font-medium">
                Nenhuma informação encontrada
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50 text-[11px] font-bold uppercase tracking-wider text-gray-500">
                      <th className="py-3.5 pl-4 pr-2 w-10">
                        <input
                          type="checkbox"
                          checked={todosDaPaginaSelecionados}
                          onChange={toggleSelecionarTodosPagina}
                          aria-label="Selecionar todos os leads da página"
                          className="rounded border-gray-300 text-blue-600 cursor-pointer"
                        />
                      </th>
                      <th className="py-3.5 px-4">Empresa / CNPJ</th>
                      <th className="py-3.5 px-4">Atividade / Enquadramento</th>
                      <th className="py-3.5 px-4">Sócio / Cidade</th>
                      <th className="py-3.5 px-4">Telefones</th>
                      <th className="py-3.5 px-4">Status / Contato</th>
                      <th className="py-3.5 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-xs sm:text-sm">
                    {leadsVisiveis.map((lead) => {
                      const temZap = Boolean(obterPrimeiroTelefoneZap(lead));
                      const emPipeline = lead.statusProspeccao === 'NO_PIPELINE';
                      const jaContatado = Boolean(lead.mensagemEnviadaEm);
                      const selecionado = idsSelecionados.includes(lead._id);

                      return (
                        <tr
                          key={lead._id}
                          onClick={() => setLeadSelecionado(lead)}
                          className={`transition-colors cursor-pointer ${
                            selecionado ? 'bg-blue-50/50 hover:bg-blue-50/70' : 'hover:bg-blue-50/30'
                          }`}
                        >
                          <td
                            onClick={(e) => e.stopPropagation()}
                            className="py-3.5 pl-4 pr-2 align-top"
                          >
                            <input
                              type="checkbox"
                              checked={selecionado}
                              onChange={() => toggleSelecionarLead(lead._id)}
                              aria-label={`Selecionar ${lead.nomeFantasia || lead.razaoSocial}`}
                              className="rounded border-gray-300 text-blue-600 cursor-pointer"
                            />
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <div className="font-bold text-gray-900 flex items-center gap-1.5">
                              <Building2 size={14} className="text-blue-600 shrink-0" />
                              <span>{lead.nomeFantasia || lead.razaoSocial}</span>
                            </div>
                            {lead.nomeFantasia && (
                              <div className="text-xs text-gray-500 truncate max-w-[250px] mt-0.5">
                                {lead.razaoSocial}
                              </div>
                            )}
                            <div className="text-[11px] text-gray-400 mt-0.5">
                              CNPJ: {formatarCnpj(lead.cnpj)}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <div className="text-xs font-semibold text-gray-800">
                              {lead.descricaoAtividadePrincipal || '—'}
                            </div>
                            <div className="flex flex-wrap gap-1.5 mt-1.5">
                              {lead.optanteMei && (
                                <span
                                  className={`text-[11px] px-2 py-0.5 rounded-md font-semibold ${
                                    lead.optanteMei === 'Sim'
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-gray-100 text-gray-600'
                                  }`}
                                >
                                  MEI: {lead.optanteMei}
                                </span>
                              )}
                              {lead.porteEmpresa && (
                                <span className="text-[11px] px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 font-medium">
                                  {lead.porteEmpresa}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <div className="text-xs font-medium text-gray-800 flex items-center gap-1.5">
                              <Users size={13} className="text-gray-400 shrink-0" />
                              <span>{extrairPrimeiroSocio(lead.socios)}</span>
                            </div>
                            <div className="text-xs text-gray-500 mt-0.5">
                              {[lead.municipio, lead.uf].filter(Boolean).join(' - ') || '—'}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            {lead.telefones && lead.telefones.length > 0 ? (
                              <div className="space-y-1">
                                {lead.telefones.slice(0, 2).map((tel, idx) => (
                                  <div
                                    key={`${lead._id}-tel-${idx}`}
                                    className="text-xs text-gray-700 flex items-center gap-1.5"
                                  >
                                    <Phone size={12} className="text-gray-400 shrink-0" />
                                    <span>{formatarTelefone(tel)}</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <span className="text-xs text-gray-400">Sem telefone</span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 align-top">
                            <div className="flex flex-col items-start gap-1">
                              {emPipeline ? (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                  No Pipeline
                                </span>
                              ) : lead.statusProspeccao === 'DESCARTADO' ? (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold bg-gray-100 text-gray-600">
                                  Descartado
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                  Novo
                                </span>
                              )}

                              {jaContatado && (
                                <span
                                  title={
                                    lead.mensagemEnviadaEm
                                      ? `Mensagem enviada em ${formatarData(lead.mensagemEnviadaEm)}`
                                      : 'Já contatado'
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200"
                                >
                                  <CheckCircle2 size={11} />
                                  <span>
                                    Contatado
                                    {lead.mensagemEnviadaEm &&
                                    formatarData(lead.mensagemEnviadaEm) !== '—'
                                      ? ` • ${formatarData(lead.mensagemEnviadaEm)}`
                                      : ''}
                                  </span>
                                </span>
                              )}
                            </div>
                          </td>

                          <td
                            onClick={(e) => e.stopPropagation()}
                            className="py-3.5 px-4 align-top text-right"
                          >
                            <div className="inline-flex flex-wrap justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setLeadSelecionado(lead)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 transition-all cursor-pointer"
                                title="Ver detalhes da planilha"
                              >
                                <Eye size={13} />
                                <span>Detalhes</span>
                              </button>

                              {temZap && (
                                <button
                                  type="button"
                                  disabled={enviandoId === lead._id}
                                  onClick={() => handleEnviarZapDireto(lead)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-all cursor-pointer disabled:opacity-50"
                                >
                                  <MessageCircle size={13} />
                                  <span>
                                    {enviandoId === lead._id
                                      ? 'Enviando...'
                                      : jaContatado
                                        ? 'Reenviar Zap'
                                        : 'Enviar Zap'}
                                  </span>
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={enviandoId === lead._id}
                                onClick={() => handleEnviarPipeline(lead, false)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-all cursor-pointer disabled:opacity-50"
                              >
                                <span>
                                  {enviandoId === lead._id
                                    ? 'Enviando...'
                                    : emPipeline
                                      ? 'Reenviar Funil'
                                      : 'Pipeline'}
                                </span>
                                <ArrowRight size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Paginação */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-gray-200 bg-gray-50 text-xs text-gray-600">
              <div>
                Mostrando <strong>{leadsVisiveis.length}</strong> de{' '}
                <strong>{paginacao.total.toLocaleString('pt-BR')}</strong> empresas (Página{' '}
                <strong>{paginacao.page}</strong> de <strong>{paginacao.totalPages}</strong>)
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={paginacao.page <= 1}
                  onClick={() => setPage((p) => Math.max(p - 1, 1))}
                  className="px-3 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
                >
                  Anterior
                </button>
                <button
                  type="button"
                  disabled={paginacao.page >= paginacao.totalPages}
                  onClick={() => setPage((p) => Math.min(p + 1, paginacao.totalPages))}
                  className="px-3 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
                >
                  Próxima
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* MODAL COMPACTO: MENSAGEM PARA ENVIO EM LOTE */}
      {modalMensagemAberto && (
        <div
          onClick={() => !enviandoLoteZap && setModalMensagemAberto(false)}
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4 z-50"
        >
          <form
            onSubmit={handleConfirmarEnvioMensagemLote}
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-md rounded-2xl border border-gray-200 shadow-2xl overflow-hidden flex flex-col text-xs"
          >
            <div className="flex items-start justify-between gap-2 px-4 py-3 border-b border-gray-100 bg-gray-50">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-gray-950 truncate">
                  Envio em Lote ({idsSelecionados.length} selecionada(s))
                </h2>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  {selecionadosComTelefone.length} com telefone válido para disparo automático.
                </p>
              </div>

              <button
                type="button"
                disabled={enviandoLoteZap}
                onClick={() => setModalMensagemAberto(false)}
                className="p-1 hover:bg-gray-200 rounded-lg text-gray-500 hover:text-gray-700 cursor-pointer shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-semibold text-gray-700">Mensagem</label>
                  <div className="flex items-center gap-1 text-[10px]">
                    <button
                      type="button"
                      onClick={() => {
                        setTextoMensagemLote((t) => `${t} {empresa}`);
                        setMensagemSalvaAviso(false);
                      }}
                      className="px-1.5 py-0.5 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium cursor-pointer"
                    >
                      {'{empresa}'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTextoMensagemLote((t) => `${t} {socio}`);
                        setMensagemSalvaAviso(false);
                      }}
                      className="px-1.5 py-0.5 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium cursor-pointer"
                    >
                      {'{socio}'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTextoMensagemLote((t) => `${t} {cidade}`);
                        setMensagemSalvaAviso(false);
                      }}
                      className="px-1.5 py-0.5 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium cursor-pointer"
                    >
                      {'{cidade}'}
                    </button>
                  </div>
                </div>

                <textarea
                  rows={3}
                  required
                  value={textoMensagemLote}
                  onChange={(e) => {
                    setTextoMensagemLote(e.target.value);
                    setMensagemSalvaAviso(false);
                  }}
                  placeholder="Digite a mensagem..."
                  className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500 text-xs leading-relaxed resize-none"
                />

                <div className="flex items-center justify-between gap-2 mt-1.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSalvarModeloMensagem}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold text-[11px] cursor-pointer"
                    >
                      <Save size={11} />
                      <span>Salvar mensagem</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRestaurarMensagemPadrao}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-700 font-medium text-[11px] cursor-pointer"
                    >
                      <RotateCcw size={11} />
                      <span>Padrão</span>
                    </button>
                  </div>
                  {mensagemSalvaAviso && (
                    <span className="text-[11px] font-semibold text-emerald-700">
                      Mensagem salva
                    </span>
                  )}
                </div>
              </div>

              <div className="bg-gray-50 border border-gray-200 rounded-xl p-2.5 space-y-1">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">
                  Prévia
                </span>
                <p className="text-xs text-gray-800 whitespace-pre-line leading-snug">
                  {exemploPreview}
                </p>
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-gray-700">
                <input
                  type="checkbox"
                  checked={enviarAoPipelineJunto}
                  onChange={(e) => setEnviarAoPipelineJunto(e.target.checked)}
                  className="rounded border-gray-300 text-blue-600"
                />
                <span>Enviar também para o Pipeline</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 px-4 py-2.5 border-t border-gray-100 bg-gray-50">
              <button
                type="button"
                disabled={enviandoLoteZap}
                onClick={() => setModalMensagemAberto(false)}
                className="px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-200/70 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>

              <button
                type="submit"
                disabled={enviandoLoteZap || !textoMensagemLote.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-all cursor-pointer disabled:opacity-50"
              >
                <Send size={13} />
                <span>{enviandoLoteZap ? 'Enviando...' : 'Enviar Mensagens'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL COMPACTO COM RODAPÉ FIXO E ROLAGEM INTERNA */}
      {leadSelecionado && (
        <div
          onClick={() => setLeadSelecionado(null)}
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4 z-50"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-md max-h-[85vh] rounded-2xl border border-gray-200 shadow-2xl overflow-hidden flex flex-col text-xs"
          >
            {/* Cabeçalho Fixo */}
            <div className="flex items-start justify-between gap-2 px-4 py-3 border-b border-gray-100 bg-gray-50 shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                    {formatarCnpj(leadSelecionado.cnpj)}
                  </span>
                  {leadSelecionado.optanteMei && (
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                        leadSelecionado.optanteMei === 'Sim'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      MEI: {leadSelecionado.optanteMei}
                    </span>
                  )}
                  {leadSelecionado.mensagemEnviadaEm && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <CheckCircle2 size={10} />
                      <span>Contatado</span>
                    </span>
                  )}
                  {leadSelecionado.situacaoCadastral && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-gray-100 text-gray-700">
                      {leadSelecionado.situacaoCadastral}
                    </span>
                  )}
                </div>

                <h2 className="text-sm font-bold text-gray-950 truncate">
                  {leadSelecionado.nomeFantasia || leadSelecionado.razaoSocial}
                </h2>
                {leadSelecionado.nomeFantasia && (
                  <p className="text-[11px] text-gray-500 truncate">
                    {leadSelecionado.razaoSocial}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setLeadSelecionado(null)}
                className="p-1 hover:bg-gray-200 rounded-lg text-gray-500 hover:text-gray-700 cursor-pointer shrink-0"
                title="Fechar"
              >
                <X size={16} />
              </button>
            </div>

            {/* Corpo Rolável */}
            <div className="p-4 space-y-2.5 flex-1 min-h-0 overflow-y-auto">
              <div className="grid grid-cols-2 gap-2 bg-gray-50 border border-gray-100 rounded-xl p-2.5">
                <div>
                  <span className="text-[10px] font-bold uppercase text-gray-400">Porte</span>
                  <p className="font-semibold text-gray-800 truncate">
                    {leadSelecionado.porteEmpresa || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-gray-400">Simples</span>
                  <p className="font-semibold text-gray-800 truncate">
                    {leadSelecionado.optanteSimples || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-gray-400">Abertura</span>
                  <p className="font-semibold text-gray-800">
                    {formatarData(leadSelecionado.dataAbertura)}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-gray-400">
                    Capital Social
                  </span>
                  <p className="font-semibold text-gray-800">
                    {formatarMoeda(leadSelecionado.capitalSocial)}
                  </p>
                </div>
              </div>

              <div className="border border-gray-200 rounded-xl p-2.5 space-y-1.5">
                <div className="text-[10px] font-bold uppercase text-gray-500 flex items-center gap-1">
                  <Briefcase size={12} className="text-blue-600" />
                  <span>Atividade</span>
                </div>
                <p className="font-semibold text-gray-900 leading-snug">
                  {leadSelecionado.codigoAtividadePrincipal
                    ? `${leadSelecionado.codigoAtividadePrincipal} - `
                    : ''}
                  {leadSelecionado.descricaoAtividadePrincipal || '—'}
                </p>
                {(leadSelecionado.descricaoAtividadesSecundarias ||
                  leadSelecionado.atividadesSecundarias) && (
                  <p className="text-[11px] text-gray-600 max-h-14 overflow-y-auto pr-1 pt-1 border-t border-gray-100 leading-snug">
                    {leadSelecionado.descricaoAtividadesSecundarias ||
                      leadSelecionado.atividadesSecundarias}
                  </p>
                )}
              </div>

              <div className="border border-gray-200 rounded-xl p-2.5 space-y-1.5">
                <div className="text-[10px] font-bold uppercase text-gray-500 flex items-center gap-1">
                  <Users size={12} className="text-blue-600" />
                  <span>Sócios e Contato</span>
                </div>
                <p className="text-gray-800 leading-snug">{leadSelecionado.socios || '—'}</p>
                <div className="pt-1 border-t border-gray-100 space-y-1">
                  {leadSelecionado.telefones && leadSelecionado.telefones.length > 0 ? (
                    leadSelecionado.telefones.map((tel, i) => (
                      <div
                        key={`modal-tel-${i}`}
                        className="flex items-center gap-1.5 text-gray-700"
                      >
                        <Phone size={11} className="text-gray-400 shrink-0" />
                        <span>{formatarTelefone(tel)}</span>
                      </div>
                    ))
                  ) : (
                    <span className="text-gray-400">Sem telefone</span>
                  )}
                  <div className="flex items-center gap-1.5 text-gray-700">
                    <Mail size={11} className="text-gray-400 shrink-0" />
                    <span className="truncate">{leadSelecionado.email || 'Sem e-mail'}</span>
                  </div>
                </div>
              </div>

              <div className="border border-gray-200 rounded-xl p-2.5 space-y-1">
                <div className="text-[10px] font-bold uppercase text-gray-500 flex items-center gap-1">
                  <MapPin size={12} className="text-blue-600" />
                  <span>Endereço</span>
                </div>
                <p className="text-gray-800 leading-snug">{enderecoCompleto(leadSelecionado)}</p>
                {leadSelecionado.loteImportacao && (
                  <p className="text-[10px] text-gray-400 flex items-center gap-1 pt-1 border-t border-gray-100 truncate">
                    <FileSpreadsheet size={11} className="shrink-0" />
                    <span className="truncate">{leadSelecionado.loteImportacao}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Rodapé Fixo com Botões Sempre Acessíveis */}
            <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-t border-gray-100 bg-gray-50 shrink-0">
              <button
                type="button"
                onClick={() => setLeadSelecionado(null)}
                className="px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-200/70 rounded-xl cursor-pointer"
              >
                Fechar
              </button>

              <div className="flex items-center gap-1.5">
                {Boolean(obterPrimeiroTelefoneZap(leadSelecionado)) && (
                  <button
                    type="button"
                    disabled={enviandoId === leadSelecionado._id}
                    onClick={() => handleEnviarZapDireto(leadSelecionado)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
                  >
                    <MessageCircle size={13} />
                    <span>
                      {leadSelecionado.mensagemEnviadaEm ? 'Reenviar Zap' : 'Enviar Zap'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={enviandoId === leadSelecionado._id}
                  onClick={() => handleEnviarPipeline(leadSelecionado, false)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50"
                >
                  <span>
                    {enviandoId === leadSelecionado._id
                      ? 'Enviando...'
                      : leadSelecionado.statusProspeccao === 'NO_PIPELINE'
                        ? 'Reenviar'
                        : 'Pipeline'}
                  </span>
                  <ArrowRight size={13} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Navbar>
  );
}