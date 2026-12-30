'use client';

import { useState, useEffect, FormEvent, useMemo, DragEvent, useCallback } from 'react';
import Navbar from '../components/navbar';
import {
  Plus,
  Trash2,
  Calendar,
  Clock,
  Flag,
  Tag,
  ListTodo,
  AlertTriangle,
  Loader2,
  Search,
  Sparkles,
  GripVertical,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  CircleDot,
  Circle,
  X,
  Pencil,
  Users,
  Briefcase,
  Video,
  Check,
} from 'lucide-react';

export type StatusTarefa = 'a_fazer' | 'em_andamento' | 'concluida';
export type EscopoTarefa = 'interna' | 'cliente';

interface ClienteOpcao {
  _id: string;
  nome: string;
  nomeEmpresa?: string;
}

interface Tarefa {
  _id: string;
  usuarioId?: string;
  usuarioEmail?: string;
  escopo: EscopoTarefa;
  clienteId?: string;
  clienteNome?: string;
  projetoNome?: string;
  responsavel?: 'voce' | 'gts';
  titulo: string;
  descricao?: string;
  data: string;
  horario?: string;
  prioridade: 'baixa' | 'media' | 'alta';
  categoria: string;
  status: StatusTarefa;
  concluida?: boolean;
}

interface Reuniao {
  _id: string;
  clienteId: string;
  clienteNome: string;
  titulo: string;
  data: string;
  horario?: string;
  confirmada: boolean;
}

const CATEGORIAS = ['Geral', 'Prospecção', 'Desenvolvimento', 'Reunião', 'Financeiro'];
const STORAGE_INTERNAS_PREFIX = '@gtsconect:tarefas_internas_v1';
const STORAGE_CLIENTES_PREFIX = '@gtsconect:tarefas_clientes_v1';
const STORAGE_REUNIOES_PREFIX = '@gtsconect:reunioes_v1';

const COLUNAS: {
  id: StatusTarefa;
  titulo: string;
  corBadge: string;
  corTopo: string;
  corFundoDrop: string;
}[] = [
  {
    id: 'a_fazer',
    titulo: 'A Fazer',
    corBadge: 'bg-slate-200 text-slate-800',
    corTopo: 'border-t-slate-500',
    corFundoDrop: 'bg-slate-100/90 border-slate-400',
  },
  {
    id: 'em_andamento',
    titulo: 'Em Andamento',
    corBadge: 'bg-blue-100 text-blue-800',
    corTopo: 'border-t-blue-600',
    corFundoDrop: 'bg-blue-50/80 border-blue-400',
  },
  {
    id: 'concluida',
    titulo: 'Concluídas',
    corBadge: 'bg-emerald-100 text-emerald-800',
    corTopo: 'border-t-emerald-600',
    corFundoDrop: 'bg-emerald-50/80 border-emerald-400',
  },
];

function getHojeLocal(): string {
  const agora = new Date();
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  const dia = String(agora.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

function obterToken(): string | null {
  if (typeof window === 'undefined') return null;
  return (
    localStorage.getItem('token') ||
    localStorage.getItem('@gtsconect:token') ||
    localStorage.getItem('authToken') ||
    null
  );
}

export default function TarefasKanbanPage() {
  const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

  const [hoje, setHoje] = useState<string>('');
  const [usuarioLogado, setUsuarioLogado] = useState<any>(null);
  const [userScopeId, setUserScopeId] = useState<string>('anonimo');

  // Separação principal: agenda interna vs tarefas vinculadas a clientes
  const [abaAtiva, setAbaAtiva] = useState<EscopoTarefa>('interna');
  const [clientes, setClientes] = useState<ClienteOpcao[]>([]);
  const [filtroClienteId, setFiltroClienteId] = useState<string>('todos');

  const [tarefas, setTarefas] = useState<Tarefa[]>([]);
  const [reunioes, setReunioes] = useState<Reuniao[]>([]);
  const [carregando, setCarregando] = useState<boolean>(true);
  const [salvando, setSalvando] = useState<boolean>(false);
  const [erro, setErro] = useState<string>('');
  const [avisoSync, setAvisoSync] = useState<string>('');

  // Modal de criação/edição de tarefa
  const [modalAberto, setModalAberto] = useState<boolean>(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);

  // Modal de reunião
  const [modalReuniaoAberto, setModalReuniaoAberto] = useState<boolean>(false);
  const [reuniaoClienteId, setReuniaoClienteId] = useState<string>('');
  const [reuniaoTitulo, setReuniaoTitulo] = useState<string>('Reunião de alinhamento');
  const [reuniaoData, setReuniaoData] = useState<string>('');
  const [reuniaoHorario, setReuniaoHorario] = useState<string>('');

  // Campos do formulário de tarefa
  const [escopoForm, setEscopoForm] = useState<EscopoTarefa>('interna');
  const [clienteIdForm, setClienteIdForm] = useState<string>('');
  const [projetoNomeForm, setProjetoNomeForm] = useState<string>('');
  const [responsavelForm, setResponsavelForm] = useState<'voce' | 'gts'>('voce');
  const [titulo, setTitulo] = useState<string>('');
  const [descricao, setDescricao] = useState<string>('');
  const [data, setData] = useState<string>('');
  const [horario, setHorario] = useState<string>('');
  const [prioridade, setPrioridade] = useState<'baixa' | 'media' | 'alta'>('media');
  const [categoria, setCategoria] = useState<string>('Geral');
  const [statusForm, setStatusForm] = useState<StatusTarefa>('a_fazer');

  // Filtros
  const [filtroPeriodo, setFiltroPeriodo] = useState<'hoje' | 'atrasadas' | 'todas'>('hoje');
  const [busca, setBusca] = useState<string>('');

  // Drag & Drop
  const [tarefaArrastandoId, setTarefaArrastandoId] = useState<string | null>(null);
  const [colunaHover, setColunaHover] = useState<StatusTarefa | null>(null);

  const normalizarTarefa = useCallback((item: any): Tarefa => {
    const escopo: EscopoTarefa =
      item?.escopo === 'cliente' || Boolean(item?.clienteId) ? 'cliente' : 'interna';
    return {
      ...item,
      _id: String(item?._id || item?.id || ''),
      escopo,
      clienteId: item?.clienteId ? String(item.clienteId) : '',
      clienteNome: item?.clienteNome ? String(item.clienteNome) : '',
      projetoNome: item?.projetoNome ? String(item.projetoNome) : '',
      responsavel: item?.responsavel === 'gts' ? 'gts' : 'voce',
      status: item.status || (item.concluida ? 'concluida' : 'a_fazer'),
    };
  }, []);

  const salvarCacheTarefas = useCallback(
    (lista: Tarefa[], scopeId = userScopeId) => {
      try {
        const internas = lista.filter((t) => t.escopo === 'interna');
        const deClientes = lista.filter((t) => t.escopo === 'cliente');
        localStorage.setItem(`${STORAGE_INTERNAS_PREFIX}:${scopeId}`, JSON.stringify(internas));
        localStorage.setItem(`${STORAGE_CLIENTES_PREFIX}:${scopeId}`, JSON.stringify(deClientes));
      } catch {
        // ignora erro de storage
      }
    },
    [userScopeId]
  );

  const salvarCacheReunioes = useCallback(
    (lista: Reuniao[], scopeId = userScopeId) => {
      try {
        localStorage.setItem(`${STORAGE_REUNIOES_PREFIX}:${scopeId}`, JSON.stringify(lista));
      } catch {
        // ignora erro de storage
      }
    },
    [userScopeId]
  );

  const carregarDados = useCallback(
    async (user: any, scopeId: string) => {
      try {
        setErro('');
        setAvisoSync('');
        const token = obterToken();
        const headers: Record<string, string> = token
          ? { Authorization: `Bearer ${token}` }
          : {};

        // Cache local apenas como apoio inicial (nunca substitui estado real do banco quando API responde)
        const cache: Tarefa[] = [];
        try {
          const intRaw = localStorage.getItem(`${STORAGE_INTERNAS_PREFIX}:${scopeId}`);
          if (intRaw) {
            const parsed = JSON.parse(intRaw);
            if (Array.isArray(parsed)) cache.push(...parsed.map(normalizarTarefa));
          }
          const cliRaw = localStorage.getItem(`${STORAGE_CLIENTES_PREFIX}:${scopeId}`);
          if (cliRaw) {
            const parsed = JSON.parse(cliRaw);
            if (Array.isArray(parsed)) cache.push(...parsed.map(normalizarTarefa));
          }
          if (cache.length > 0) setTarefas(cache);

          const reunRaw = localStorage.getItem(`${STORAGE_REUNIOES_PREFIX}:${scopeId}`);
          if (reunRaw) {
            const parsedReun = JSON.parse(reunRaw);
            if (Array.isArray(parsedReun)) setReunioes(parsedReun);
          }
        } catch {
          // ignora cache inválido
        }

        // Busca clientes para vínculo
        const resClientes = await fetch(`${apiUrl}/api/clientes`, {
          headers,
          cache: 'no-store',
        });
        if (resClientes.ok) {
          const dataCli = await resClientes.json().catch(() => []);
          const listaCli = Array.isArray(dataCli?.clientes)
            ? dataCli.clientes
            : Array.isArray(dataCli)
              ? dataCli
              : [];
          setClientes(
            listaCli.map((c: any) => ({
              _id: String(c._id || c.id),
              nome: String(c.nome || c.nomeEmpresa || 'Cliente'),
              nomeEmpresa: c.nomeEmpresa ? String(c.nomeEmpresa) : undefined,
            }))
          );
        }

        // Busca tarefas no banco
        const resTarefas = await fetch(`${apiUrl}/api/tarefas`, {
          headers,
          cache: 'no-store',
        });
        if (resTarefas.ok) {
          const lista = await resTarefas.json().catch(() => []);
          if (Array.isArray(lista)) {
            const userId = String(user?.id || user?._id || '').trim();
            const userEmail = String(user?.email || '').trim().toLowerCase();

            const filtradas = lista.map(normalizarTarefa).filter((item) => {
              if (item.escopo === 'cliente') return true;
              const donoId = String(item.usuarioId || '').trim();
              const donoEmail = String(item.usuarioEmail || '').trim().toLowerCase();
              if (!donoId && !donoEmail) return true;
              return (userId && donoId === userId) || (userEmail && donoEmail === userEmail);
            });

            setTarefas(filtradas);
            salvarCacheTarefas(filtradas, scopeId);
          }
        } else {
          const errBody = await resTarefas.json().catch(() => ({}));
          setErro(
            errBody?.erro ||
              `Falha ao carregar tarefas do banco (HTTP ${resTarefas.status}). Verifique a sessão.`
          );
        }

        // Busca reuniões (se rota existir)
        const resReun = await fetch(`${apiUrl}/api/reunioes`, {
          headers,
          cache: 'no-store',
        });
        if (resReun.ok) {
          const dataReun = await resReun.json().catch(() => []);
          const listaReun = Array.isArray(dataReun?.reunioes)
            ? dataReun.reunioes
            : Array.isArray(dataReun)
              ? dataReun
              : [];
          const normalizadas: Reuniao[] = listaReun.map((r: any, idx: number) => ({
            _id: String(r._id || r.id || `reun-${idx}`),
            clienteId: String(r.clienteId || ''),
            clienteNome: String(r.clienteNome || 'Cliente'),
            titulo: String(r.titulo || 'Reunião de alinhamento'),
            data: String(r.data || getHojeLocal()),
            horario: r.horario ? String(r.horario) : undefined,
            confirmada: Boolean(r.confirmada),
          }));
          setReunioes(normalizadas);
          salvarCacheReunioes(normalizadas, scopeId);
        }
      } catch {
        setErro('Não foi possível conectar ao back-end para sincronizar tarefas.');
      } finally {
        setCarregando(false);
      }
    },
    [apiUrl, normalizarTarefa, salvarCacheReunioes, salvarCacheTarefas]
  );

  useEffect(() => {
    const dataAtual = getHojeLocal();
    setHoje(dataAtual);
    setData(dataAtual);
    setReuniaoData(dataAtual);

    let userParsed: any = null;
    try {
      const raw = localStorage.getItem('@gtsconect:usuario');
      if (raw) {
        userParsed = JSON.parse(raw);
        setUsuarioLogado(userParsed);
      }
    } catch {
      // ignora erro de leitura
    }

    const identificadorUnico = String(
      userParsed?.id || userParsed?._id || userParsed?.email || 'anonimo'
    ).toLowerCase();
    setUserScopeId(identificadorUnico);

    carregarDados(userParsed, identificadorUnico);
  }, [carregarDados]);

  const abrirModalNova = (statusInicial: StatusTarefa = 'a_fazer') => {
    setEditandoId(null);
    setEscopoForm(abaAtiva);
    setClienteIdForm(filtroClienteId !== 'todos' ? filtroClienteId : clientes[0]?._id || '');
    setProjetoNomeForm('');
    setResponsavelForm('voce');
    setTitulo('');
    setDescricao('');
    setData(hoje || getHojeLocal());
    setHorario('');
    setPrioridade('media');
    setCategoria(abaAtiva === 'cliente' ? 'Desenvolvimento' : 'Geral');
    setStatusForm(statusInicial);
    setErro('');
    setModalAberto(true);
  };

  const abrirModalEditar = (t: Tarefa) => {
    setEditandoId(t._id);
    setEscopoForm(t.escopo);
    setClienteIdForm(t.clienteId || '');
    setProjetoNomeForm(t.projetoNome || '');
    setResponsavelForm(t.responsavel || 'voce');
    setTitulo(t.titulo);
    setDescricao(t.descricao || '');
    setData(t.data || hoje || getHojeLocal());
    setHorario(t.horario || '');
    setPrioridade(t.prioridade);
    setCategoria(t.categoria || 'Geral');
    setStatusForm(t.status);
    setErro('');
    setModalAberto(true);
  };

  const handleSalvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!titulo.trim()) return;

    if (escopoForm === 'cliente' && !clienteIdForm) {
      setErro('Selecione o cliente para vincular esta tarefa.');
      return;
    }

    setSalvando(true);
    setErro('');
    setAvisoSync('');

    const clienteSelecionado = clientes.find((c) => c._id === clienteIdForm);
    const userId = usuarioLogado?.id || usuarioLogado?._id || '';
    const userEmail = usuarioLogado?.email || '';

    const payload = {
      usuarioId: userId,
      usuarioEmail: userEmail,
      escopo: escopoForm,
      clienteId: escopoForm === 'cliente' ? clienteIdForm : '',
      clienteNome: escopoForm === 'cliente' ? clienteSelecionado?.nome || '' : '',
      projetoNome: escopoForm === 'cliente' ? projetoNomeForm.trim() : '',
      responsavel: escopoForm === 'cliente' ? responsavelForm : 'voce',
      titulo: titulo.trim(),
      descricao: descricao.trim(),
      data: data || hoje || getHojeLocal(),
      horario,
      prioridade,
      categoria,
      status: statusForm,
      concluida: statusForm === 'concluida',
    };

    try {
      const token = obterToken();
      if (!token) {
        throw new Error('Token de autenticação não encontrado. Faça login novamente.');
      }

      const headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      };

      if (editandoId) {
        const res = await fetch(`${apiUrl}/api/tarefas/${editandoId}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify(payload),
        });
        const errData = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(errData.erro || `Falha ao atualizar no banco (HTTP ${res.status}).`);
        }
        const atualizada = normalizarTarefa(errData);
        setTarefas((prev) => {
          const lista = prev.map((t) => (t._id === editandoId ? atualizada : t));
          salvarCacheTarefas(lista);
          return lista;
        });
      } else {
        const res = await fetch(`${apiUrl}/api/tarefas`, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
        const dataRes = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(dataRes.erro || `Falha ao salvar no banco (HTTP ${res.status}).`);
        }
        const criada = normalizarTarefa(dataRes);
        setTarefas((prev) => {
          const lista = [criada, ...prev];
          salvarCacheTarefas(lista);
          return lista;
        });
      }

      setAbaAtiva(escopoForm);
      setModalAberto(false);
    } catch (err: any) {
      setErro(err?.message || 'Erro ao salvar tarefa no banco.');
    } finally {
      setSalvando(false);
    }
  };

  const handleCriarReuniao = async (e: FormEvent) => {
    e.preventDefault();
    if (!reuniaoClienteId || !reuniaoTitulo.trim()) return;

    const clienteSel = clientes.find((c) => c._id === reuniaoClienteId);
    const payload = {
      clienteId: reuniaoClienteId,
      clienteNome: clienteSel?.nome || 'Cliente',
      titulo: reuniaoTitulo.trim(),
      data: reuniaoData || hoje || getHojeLocal(),
      horario: reuniaoHorario || undefined,
    };

    try {
      const token = obterToken();
      const res = await fetch(`${apiUrl}/api/reunioes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const criada = await res.json().catch(() => null);
        const nova: Reuniao = {
          _id: String(criada?._id || criada?.id || `reun-${Date.now()}`),
          clienteId: payload.clienteId,
          clienteNome: payload.clienteNome,
          titulo: payload.titulo,
          data: payload.data,
          horario: payload.horario,
          confirmada: Boolean(criada?.confirmada),
        };
        const atualizadas = [nova, ...reunioes];
        setReunioes(atualizadas);
        salvarCacheReunioes(atualizadas);
        setModalReuniaoAberto(false);
        return;
      }

      setAvisoSync(`Não foi possível salvar a reunião no banco (HTTP ${res.status}).`);
    } catch {
      setAvisoSync('Sem conexão com o back-end para salvar a reunião.');
    }
  };

  const moverTarefa = async (id: string, novoStatus: StatusTarefa) => {
    const tarefaAtual = tarefas.find((t) => t._id === id);
    if (!tarefaAtual || tarefaAtual.status === novoStatus) return;

    const estadoAnterior = tarefas;
    const listaAtualizada = tarefas.map((t) =>
      t._id === id
        ? { ...t, status: novoStatus, concluida: novoStatus === 'concluida' }
        : t
    );
    setTarefas(listaAtualizada);
    setAvisoSync('');

    try {
      const token = obterToken();
      if (!token) throw new Error('Sessão expirada.');

      const res = await fetch(`${apiUrl}/api/tarefas/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status: novoStatus,
          concluida: novoStatus === 'concluida',
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.erro || `HTTP ${res.status}`);
      }

      const atualizada = normalizarTarefa(await res.json());
      const finalLista = listaAtualizada.map((t) => (t._id === id ? atualizada : t));
      setTarefas(finalLista);
      salvarCacheTarefas(finalLista);
    } catch (err: any) {
      setTarefas(estadoAnterior);
      setAvisoSync(`Não foi possível mover a tarefa no banco: ${err?.message || 'erro'}.`);
    }
  };

  const handleExcluir = async (id: string) => {
    const estadoAnterior = tarefas;
    const filtrada = tarefas.filter((t) => t._id !== id);
    setTarefas(filtrada);
    setAvisoSync('');

    try {
      const token = obterToken();
      if (!token) throw new Error('Sessão expirada.');

      const res = await fetch(`${apiUrl}/api/tarefas/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.erro || `HTTP ${res.status}`);
      }

      salvarCacheTarefas(filtrada);
    } catch (err: any) {
      setTarefas(estadoAnterior);
      setAvisoSync(`Não foi possível excluir no banco: ${err?.message || 'erro'}.`);
    }
  };

  const handleDragStart = (e: DragEvent<HTMLDivElement>, id: string) => {
    setTarefaArrastandoId(id);
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>, coluna: StatusTarefa) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (colunaHover !== coluna) setColunaHover(coluna);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>, colunaDestino: StatusTarefa) => {
    e.preventDefault();
    const idArrastado = e.dataTransfer.getData('text/plain') || tarefaArrastandoId;
    setColunaHover(null);
    setTarefaArrastandoId(null);
    if (idArrastado) moverTarefa(idArrastado, colunaDestino);
  };

  const tarefasInternas = useMemo(
    () => tarefas.filter((t) => t.escopo === 'interna'),
    [tarefas]
  );
  const tarefasClientes = useMemo(
    () => tarefas.filter((t) => t.escopo === 'cliente'),
    [tarefas]
  );

  const tarefasDaAba = abaAtiva === 'interna' ? tarefasInternas : tarefasClientes;

  const tarefasDeHoje = hoje ? tarefasDaAba.filter((t) => t.data === hoje) : [];
  const tarefasAtrasadas = hoje
    ? tarefasDaAba.filter((t) => t.data < hoje && t.status !== 'concluida')
    : [];
  const concluidasHoje = tarefasDeHoje.filter((t) => t.status === 'concluida').length;
  const percentualHoje =
    tarefasDeHoje.length > 0 ? Math.round((concluidasHoje / tarefasDeHoje.length) * 100) : 0;

  const tarefasFiltradas = useMemo(() => {
    const pesoPrioridade = { alta: 0, media: 1, baixa: 2 };

    return tarefasDaAba
      .filter((t) => {
        if (abaAtiva === 'cliente' && filtroClienteId !== 'todos') {
          if (t.clienteId !== filtroClienteId) return false;
        }
        if (filtroPeriodo === 'hoje') return hoje ? t.data === hoje : true;
        if (filtroPeriodo === 'atrasadas')
          return hoje ? t.data < hoje && t.status !== 'concluida' : false;
        return true;
      })
      .filter((t) => {
        if (!busca.trim()) return true;
        const termo = busca.toLowerCase();
        return (
          t.titulo.toLowerCase().includes(termo) ||
          (t.descricao && t.descricao.toLowerCase().includes(termo)) ||
          (t.clienteNome && t.clienteNome.toLowerCase().includes(termo)) ||
          t.categoria.toLowerCase().includes(termo)
        );
      })
      .sort((a, b) => {
        if (a.horario && b.horario && a.horario !== b.horario) {
          return a.horario.localeCompare(b.horario);
        }
        return pesoPrioridade[a.prioridade] - pesoPrioridade[b.prioridade];
      });
  }, [tarefasDaAba, abaAtiva, filtroClienteId, filtroPeriodo, hoje, busca]);

  const badgePrioridade = (p: Tarefa['prioridade']) => {
    if (p === 'alta') return 'bg-red-50 text-red-700 border-red-200';
    if (p === 'media') return 'bg-amber-50 text-amber-700 border-amber-200';
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  };

  const labelPrioridade = (p: Tarefa['prioridade']) => {
    if (p === 'alta') return 'Alta';
    if (p === 'media') return 'Média';
    return 'Baixa';
  };

  const formatarDataBR = (iso: string) => {
    if (!iso) return '';
    if (hoje && iso === hoje) return 'Hoje';
    const [ano, mes, dia] = iso.split('-');
    return `${dia}/${mes}/${ano}`;
  };

  const iconeColuna = (id: StatusTarefa) => {
    if (id === 'a_fazer') return <Circle size={16} className="text-slate-500" />;
    if (id === 'em_andamento') return <CircleDot size={16} className="text-blue-600" />;
    return <CheckCircle2 size={16} className="text-emerald-600" />;
  };

  return (
    <Navbar>
      <div className="w-full min-h-screen bg-gray-50 p-6 md:p-8 flex flex-col">
        <div className="max-w-full mx-auto w-full space-y-6 flex-1 flex flex-col">
          {/* Cabeçalho */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-gray-200 pb-5">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-md shadow-blue-500/10">
                <ListTodo size={24} />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-950">Tarefas & Reuniões</h1>
                <p className="text-xs text-gray-500">
                  {abaAtiva === 'interna'
                    ? 'Agenda interna do dia — o cliente nunca vê tarefas desta aba.'
                    : 'Tarefas vinculadas a clientes — sincronizadas com o app do cliente.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="bg-white border border-gray-200 rounded-xl px-4 py-2.5 shadow-sm min-w-[210px]">
                <div className="flex items-center justify-between text-xs font-semibold text-gray-600 mb-1">
                  <span className="flex items-center gap-1">
                    <Sparkles size={13} className="text-blue-600" />
                    Hoje
                  </span>
                  <span className="text-blue-600 font-bold">
                    {concluidasHoje}/{tarefasDeHoje.length} ({percentualHoje}%)
                  </span>
                </div>
                <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 transition-all duration-300 rounded-full"
                    style={{ width: `${percentualHoje}%` }}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setReuniaoClienteId(clientes[0]?._id || '');
                  setReuniaoTitulo('Reunião de alinhamento');
                  setReuniaoData(hoje || getHojeLocal());
                  setReuniaoHorario('');
                  setModalReuniaoAberto(true);
                }}
                className="flex items-center justify-center gap-2 px-3.5 py-2.5 text-sm font-semibold text-gray-700 bg-white hover:bg-gray-100 border border-gray-200 rounded-xl transition-all cursor-pointer"
              >
                <Video size={16} className="text-blue-600" />
                <span>Marcar Reunião</span>
              </button>

              <button
                type="button"
                onClick={() => abrirModalNova('a_fazer')}
                className="flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all shadow-md shadow-blue-500/10 active:scale-95 cursor-pointer"
              >
                <Plus size={18} />
                <span>Nova Tarefa</span>
              </button>
            </div>
          </div>

          {/* Seletor de Frente: Agenda Interna vs Tarefas de Clientes */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="inline-flex bg-white border border-gray-200 p-1 rounded-2xl shadow-sm w-fit">
              <button
                type="button"
                onClick={() => setAbaAtiva('interna')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  abaAtiva === 'interna'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                <Briefcase size={14} />
                <span>Agenda Interna ({tarefasInternas.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setAbaAtiva('cliente')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  abaAtiva === 'cliente'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                <Users size={14} />
                <span>Tarefas de Clientes ({tarefasClientes.length})</span>
              </button>
            </div>

            {abaAtiva === 'cliente' && (
              <select
                value={filtroClienteId}
                onChange={(e) => setFiltroClienteId(e.target.value)}
                className="px-3.5 py-2 bg-white border border-gray-200 rounded-xl text-xs font-semibold text-gray-800 outline-none focus:border-blue-500 cursor-pointer"
              >
                <option value="todos">Todos os clientes vinculados</option>
                {clientes.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.nome}
                    {c.nomeEmpresa ? ` (${c.nomeEmpresa})` : ''}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Reuniões Marcadas */}
          {abaAtiva === 'cliente' && reunioes.length > 0 && (
            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-500">
                <Video size={14} className="text-blue-600" />
                <span>Reuniões marcadas com clientes</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {reunioes
                  .filter((r) => filtroClienteId === 'todos' || r.clienteId === filtroClienteId)
                  .map((r) => (
                    <div
                      key={r._id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-gray-50 border border-gray-200"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-gray-900 truncate">{r.titulo}</p>
                        <p className="text-[11px] text-gray-500 truncate">
                          {r.clienteNome} · {formatarDataBR(r.data)}
                          {r.horario ? ` às ${r.horario}` : ''}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                          r.confirmada
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {r.confirmada && <Check size={11} />}
                        {r.confirmada ? 'Confirmada' : 'Aguardando'}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {(erro || avisoSync) && (
            <div className="flex items-center gap-2 p-3.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl">
              <AlertTriangle size={18} className="shrink-0" />
              <span>{erro || avisoSync}</span>
            </div>
          )}

          {/* Barra de Filtros */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-gray-200 rounded-2xl p-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFiltroPeriodo('hoje')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  filtroPeriodo === 'hoje'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                Hoje ({tarefasDeHoje.length})
              </button>

              <button
                type="button"
                onClick={() => setFiltroPeriodo('atrasadas')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                  filtroPeriodo === 'atrasadas'
                    ? 'bg-red-600 text-white shadow-sm'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                <span>Atrasadas</span>
                {tarefasAtrasadas.length > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      filtroPeriodo === 'atrasadas'
                        ? 'bg-white text-red-600'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {tarefasAtrasadas.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setFiltroPeriodo('todas')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  filtroPeriodo === 'todas'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                Todas ({tarefasDaAba.length})
              </button>
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                type="text"
                placeholder="Buscar no quadro..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* QUADRO KANBAN */}
          {carregando ? (
            <div className="flex items-center justify-center py-20 text-gray-500 gap-2 text-sm">
              <Loader2 size={20} className="animate-spin text-blue-600" />
              <span>Carregando quadro de tarefas...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 items-start">
              {COLUNAS.map((coluna) => {
                const cardsDaColuna = tarefasFiltradas.filter((t) => t.status === coluna.id);
                const estaEmHover = colunaHover === coluna.id;

                return (
                  <div
                    key={coluna.id}
                    onDragOver={(e) => handleDragOver(e, coluna.id)}
                    onDragLeave={() => setColunaHover(null)}
                    onDrop={(e) => handleDrop(e, coluna.id)}
                    className={`rounded-2xl border border-gray-200 border-t-4 ${
                      coluna.corTopo
                    } p-4 min-h-[460px] flex flex-col transition-colors ${
                      estaEmHover ? coluna.corFundoDrop : 'bg-gray-100/70'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-4 px-1">
                      <div className="flex items-center gap-2">
                        {iconeColuna(coluna.id)}
                        <h2 className="text-sm font-bold text-gray-800">{coluna.titulo}</h2>
                        <span
                          className={`px-2 py-0.5 text-xs font-bold rounded-full ${coluna.corBadge}`}
                        >
                          {cardsDaColuna.length}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => abrirModalNova(coluna.id)}
                        title={`Adicionar em ${coluna.titulo}`}
                        className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-white rounded-lg transition-colors cursor-pointer"
                      >
                        <Plus size={16} />
                      </button>
                    </div>

                    <div className="space-y-3 flex-1">
                      {cardsDaColuna.length === 0 ? (
                        <div className="border border-dashed border-gray-300 rounded-xl p-8 text-center text-xs text-gray-400">
                          Arraste uma tarefa para cá ou clique no <strong>+</strong> acima.
                        </div>
                      ) : (
                        cardsDaColuna.map((tarefa) => {
                          const atrasada = Boolean(
                            hoje && tarefa.data < hoje && tarefa.status !== 'concluida'
                          );
                          const sendoArrastada = tarefaArrastandoId === tarefa._id;

                          return (
                            <div
                              key={tarefa._id}
                              draggable
                              onDragStart={(e) => handleDragStart(e, tarefa._id)}
                              onDragEnd={() => {
                                setTarefaArrastandoId(null);
                                setColunaHover(null);
                              }}
                              className={`bg-white rounded-xl border p-4 shadow-sm transition-all cursor-grab active:cursor-grabbing ${
                                sendoArrastada
                                  ? 'opacity-40 scale-[0.98] border-blue-400'
                                  : atrasada
                                    ? 'border-red-200 hover:border-red-400'
                                    : 'border-gray-200 hover:border-blue-400 hover:shadow-md'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2 mb-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <GripVertical
                                    size={14}
                                    className="text-gray-300 shrink-0 -ml-1"
                                  />
                                  <span
                                    className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${badgePrioridade(
                                      tarefa.prioridade
                                    )}`}
                                  >
                                    {labelPrioridade(tarefa.prioridade)}
                                  </span>
                                  <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-blue-50 text-blue-700 border border-blue-100">
                                    {tarefa.categoria}
                                  </span>
                                  {tarefa.escopo === 'cliente' && (
                                    <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                                      {tarefa.clienteNome || 'Cliente'}
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => abrirModalEditar(tarefa)}
                                    title="Editar tarefa"
                                    className="p-1 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <Pencil size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleExcluir(tarefa._id)}
                                    title="Excluir tarefa"
                                    className="p-1 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </div>

                              <h3
                                className={`text-sm font-bold leading-snug ${
                                  tarefa.status === 'concluida'
                                    ? 'line-through text-gray-400'
                                    : 'text-gray-900'
                                }`}
                              >
                                {tarefa.titulo}
                              </h3>

                              {tarefa.descricao && (
                                <p className="text-xs text-gray-500 mt-1.5 line-clamp-2">
                                  {tarefa.descricao}
                                </p>
                              )}

                              <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-gray-100">
                                <div className="flex items-center gap-2.5 text-[11px] text-gray-500">
                                  <span
                                    className={`inline-flex items-center gap-1 font-medium ${
                                      atrasada ? 'text-red-600 font-semibold' : ''
                                    }`}
                                  >
                                    <Calendar size={11} />
                                    {formatarDataBR(tarefa.data)}
                                  </span>

                                  {tarefa.horario && (
                                    <span className="inline-flex items-center gap-1">
                                      <Clock size={11} />
                                      {tarefa.horario}
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1">
                                  {tarefa.status !== 'a_fazer' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        moverTarefa(
                                          tarefa._id,
                                          tarefa.status === 'concluida'
                                            ? 'em_andamento'
                                            : 'a_fazer'
                                        )
                                      }
                                      title="Voltar etapa"
                                      className="p-1 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-md transition-colors cursor-pointer"
                                    >
                                      <ArrowLeft size={13} />
                                    </button>
                                  )}

                                  {tarefa.status !== 'concluida' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        moverTarefa(
                                          tarefa._id,
                                          tarefa.status === 'a_fazer'
                                            ? 'em_andamento'
                                            : 'concluida'
                                        )
                                      }
                                      title="Avançar etapa"
                                      className="p-1 text-blue-600 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                                    >
                                      <ArrowRight size={13} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* MODAL CRIAR / EDITAR TAREFA */}
        {modalAberto && (
          <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div
              style={{ maxWidth: '480px' }}
              className="bg-white w-full rounded-2xl border border-gray-200 shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 bg-gray-50">
                <h2 className="text-sm font-bold text-gray-950 flex items-center gap-2">
                  <ListTodo size={16} className="text-blue-600" />
                  {editandoId ? 'Editar Tarefa' : 'Nova Tarefa'}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalAberto(false)}
                  className="p-1 hover:bg-gray-200 rounded-lg text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleSalvar} className="p-5 space-y-3.5">
                {erro && (
                  <div className="p-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl">
                    {erro}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 bg-gray-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setEscopoForm('interna')}
                    className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      escopoForm === 'interna' ? 'bg-slate-900 text-white' : 'text-gray-600'
                    }`}
                  >
                    Agenda Interna
                  </button>
                  <button
                    type="button"
                    onClick={() => setEscopoForm('cliente')}
                    className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      escopoForm === 'cliente' ? 'bg-blue-600 text-white' : 'text-gray-600'
                    }`}
                  >
                    Vincular a Cliente
                  </button>
                </div>

                {escopoForm === 'cliente' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-gray-600 mb-1">
                        Cliente *
                      </label>
                      <select
                        required
                        value={clienteIdForm}
                        onChange={(e) => setClienteIdForm(e.target.value)}
                        className="w-full px-2.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 outline-none"
                      >
                        <option value="">Selecione...</option>
                        {clientes.map((c) => (
                          <option key={c._id} value={c._id}>
                            {c.nome}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-600 mb-1">
                        Quem executa
                      </label>
                      <select
                        value={responsavelForm}
                        onChange={(e) => setResponsavelForm(e.target.value as 'voce' | 'gts')}
                        className="w-full px-2.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 outline-none"
                      >
                        <option value="voce">Para o cliente (ex.: enviar fotos)</option>
                        <option value="gts">Equipe GTS</option>
                      </select>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">
                    Título da Tarefa *
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    placeholder={
                      escopoForm === 'cliente'
                        ? 'Ex: Enviar fotos da fachada pelo WhatsApp'
                        : 'Ex: Revisar proposta comercial'
                    }
                    value={titulo}
                    onChange={(e) => setTitulo(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-900 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">
                    Descrição / Detalhes
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Observações, links ou instrução para o cliente..."
                    value={descricao}
                    onChange={(e) => setDescricao(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">Data</label>
                    <div className="flex items-center gap-1.5 px-2.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs">
                      <Calendar size={13} className="text-gray-400 shrink-0" />
                      <input
                        type="date"
                        value={data}
                        onChange={(e) => setData(e.target.value)}
                        className="w-full bg-transparent text-gray-800 outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">
                      Horário
                    </label>
                    <div className="flex items-center gap-1.5 px-2.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs">
                      <Clock size={13} className="text-gray-400 shrink-0" />
                      <input
                        type="time"
                        value={horario}
                        onChange={(e) => setHorario(e.target.value)}
                        className="w-full bg-transparent text-gray-800 outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">
                      Coluna
                    </label>
                    <select
                      value={statusForm}
                      onChange={(e) => setStatusForm(e.target.value as StatusTarefa)}
                      className="w-full px-2.5 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 outline-none cursor-pointer"
                    >
                      <option value="a_fazer">A Fazer</option>
                      <option value="em_andamento">Em Andamento</option>
                      <option value="concluida">Concluída</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">
                      Prioridade
                    </label>
                    <div className="flex items-center gap-1 px-2 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs">
                      <Flag size={12} className="text-gray-400 shrink-0" />
                      <select
                        value={prioridade}
                        onChange={(e) =>
                          setPrioridade(e.target.value as 'baixa' | 'media' | 'alta')
                        }
                        className="w-full bg-transparent text-gray-800 outline-none cursor-pointer"
                      >
                        <option value="alta">Alta</option>
                        <option value="media">Média</option>
                        <option value="baixa">Baixa</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">
                      Categoria
                    </label>
                    <div className="flex items-center gap-1 px-2 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs">
                      <Tag size={12} className="text-gray-400 shrink-0" />
                      <select
                        value={categoria}
                        onChange={(e) => setCategoria(e.target.value)}
                        className="w-full bg-transparent text-gray-800 outline-none cursor-pointer"
                      >
                        {CATEGORIAS.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2.5 pt-3 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => setModalAberto(false)}
                    className="px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-xl transition-all cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={salvando || !titulo.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all shadow-md shadow-blue-500/10 disabled:opacity-50 cursor-pointer"
                  >
                    {salvando && <Loader2 size={14} className="animate-spin" />}
                    <span>{editandoId ? 'Salvar Alterações' : 'Criar Tarefa'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL MARCAR REUNIÃO */}
        {modalReuniaoAberto && (
          <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div
              style={{ maxWidth: '440px' }}
              className="bg-white w-full rounded-2xl border border-gray-200 shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100 bg-gray-50">
                <h2 className="text-sm font-bold text-gray-950 flex items-center gap-2">
                  <Video size={16} className="text-blue-600" />
                  Marcar Reunião com Cliente
                </h2>
                <button
                  type="button"
                  onClick={() => setModalReuniaoAberto(false)}
                  className="p-1 hover:bg-gray-200 rounded-lg text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleCriarReuniao} className="p-5 space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">
                    Cliente *
                  </label>
                  <select
                    required
                    value={reuniaoClienteId}
                    onChange={(e) => setReuniaoClienteId(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 outline-none"
                  >
                    <option value="">Selecione...</option>
                    {clientes.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">
                    Título *
                  </label>
                  <input
                    type="text"
                    required
                    value={reuniaoTitulo}
                    onChange={(e) => setReuniaoTitulo(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-900 outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">Data</label>
                    <input
                      type="date"
                      value={reuniaoData}
                      onChange={(e) => setReuniaoData(e.target.value)}
                      className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">Horário</label>
                    <input
                      type="time"
                      value={reuniaoHorario}
                      onChange={(e) => setReuniaoHorario(e.target.value)}
                      className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => setModalReuniaoAberto(false)}
                    className="px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-xl cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl cursor-pointer"
                  >
                    Salvar Reunião
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </Navbar>
  );
}
