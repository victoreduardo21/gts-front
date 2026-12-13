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
} from 'lucide-react';

export type StatusTarefa = 'a_fazer' | 'em_andamento' | 'concluida';

interface Tarefa {
  _id: string;
  usuarioId?: string;
  usuarioEmail?: string;
  titulo: string;
  descricao?: string;
  data: string;
  horario?: string;
  prioridade: 'baixa' | 'media' | 'alta';
  categoria: string;
  status: StatusTarefa;
  concluida?: boolean;
}

const CATEGORIAS = ['Geral', 'Prospecção', 'Desenvolvimento', 'Reunião', 'Financeiro'];
const STORAGE_TAREFAS_PREFIX = '@gtsconect:tarefas_kanban_v1';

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
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  const [hoje, setHoje] = useState<string>('');
  const [usuarioLogado, setUsuarioLogado] = useState<any>(null);
  const [storageKeyUsuario, setStorageKeyUsuario] = useState<string>('');

  const [tarefas, setTarefas] = useState<Tarefa[]>([]);
  const [carregando, setCarregando] = useState<boolean>(true);
  const [salvando, setSalvando] = useState<boolean>(false);
  const [erro, setErro] = useState<string>('');

  // Modal de criação/edição
  const [modalAberto, setModalAberto] = useState<boolean>(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);

  // Campos do formulário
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

  const normalizarTarefa = useCallback(
    (item: any): Tarefa => ({
      ...item,
      status: item.status || (item.concluida ? 'concluida' : 'a_fazer'),
    }),
    []
  );

  const filtrarTarefasDaConta = useCallback((lista: Tarefa[], user: any): Tarefa[] => {
    if (!user) return lista;

    const userId = String(user.id || user._id || '').trim();
    const userEmail = String(user.email || '').trim().toLowerCase();

    return lista.filter((item) => {
      const donoId = String(item.usuarioId || '').trim();
      const donoEmail = String(item.usuarioEmail || '').trim().toLowerCase();

      if (!donoId && !donoEmail) return true;

      return (userId && donoId === userId) || (userEmail && donoEmail === userEmail);
    });
  }, []);

  const salvarCacheLocal = useCallback(
    (lista: Tarefa[], chave = storageKeyUsuario) => {
      if (!chave) return;
      try {
        localStorage.setItem(chave, JSON.stringify(lista));
      } catch {
        // ignora erro de storage
      }
    },
    [storageKeyUsuario]
  );

  const carregarTarefas = useCallback(
    async (user: any, chaveStorage: string) => {
      try {
        setErro('');

        if (chaveStorage) {
          const cacheRaw = localStorage.getItem(chaveStorage);
          if (cacheRaw) {
            const parsed = JSON.parse(cacheRaw);
            if (Array.isArray(parsed)) {
              setTarefas(filtrarTarefasDaConta(parsed.map(normalizarTarefa), user));
            }
          }
        }

        const token = obterToken();
        const res = await fetch(`${apiUrl}/api/tarefas`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });

        if (res.ok) {
          const lista = await res.json();
          if (Array.isArray(lista)) {
            const pessoais = filtrarTarefasDaConta(lista.map(normalizarTarefa), user);
            setTarefas(pessoais);
            salvarCacheLocal(pessoais, chaveStorage);
          }
        } else {
          const bodyErr = await res.json().catch(() => ({}));
          if (bodyErr?.erro) {
            setErro(`API (/api/tarefas): ${bodyErr.erro}`);
          }
        }
      } catch {
        setErro('Não foi possível conectar ao back-end para carregar as tarefas.');
      } finally {
        setCarregando(false);
      }
    },
    [apiUrl, filtrarTarefasDaConta, normalizarTarefa, salvarCacheLocal]
  );

  useEffect(() => {
    const dataAtual = getHojeLocal();
    setHoje(dataAtual);
    setData(dataAtual);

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

    const identificadorUnico =
      userParsed?.id || userParsed?._id || userParsed?.email || 'anonimo';
    const chavePessoal = `${STORAGE_TAREFAS_PREFIX}:${String(identificadorUnico).toLowerCase()}`;
    setStorageKeyUsuario(chavePessoal);

    carregarTarefas(userParsed, chavePessoal);
  }, [carregarTarefas]);

  const abrirModalNova = (statusInicial: StatusTarefa = 'a_fazer') => {
    setEditandoId(null);
    setTitulo('');
    setDescricao('');
    setData(hoje || getHojeLocal());
    setHorario('');
    setPrioridade('media');
    setCategoria('Geral');
    setStatusForm(statusInicial);
    setErro('');
    setModalAberto(true);
  };

  const abrirModalEditar = (t: Tarefa) => {
    setEditandoId(t._id);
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

    setSalvando(true);
    setErro('');

    const userId = usuarioLogado?.id || usuarioLogado?._id || '';
    const userEmail = usuarioLogado?.email || '';

    const payload = {
      usuarioId: userId,
      usuarioEmail: userEmail,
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

      if (editandoId) {
        if (!editandoId.startsWith('local-')) {
          const res = await fetch(`${apiUrl}/api/tarefas/${editandoId}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify(payload),
          });

          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.erro || `Falha ao atualizar no banco (HTTP ${res.status}).`);
          }

          const atualizada = normalizarTarefa(await res.json());
          setTarefas((prev) => {
            const lista = prev.map((t) => (t._id === editandoId ? atualizada : t));
            salvarCacheLocal(lista);
            return lista;
          });
        } else {
          setTarefas((prev) => {
            const lista = prev.map((t) => (t._id === editandoId ? { ...t, ...payload } : t));
            salvarCacheLocal(lista);
            return lista;
          });
        }
      } else {
        const res = await fetch(`${apiUrl}/api/tarefas`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.erro || `Falha ao salvar no banco (HTTP ${res.status}).`);
        }

        const criada = normalizarTarefa(await res.json());
        setTarefas((prev) => {
          const lista = [criada, ...prev];
          salvarCacheLocal(lista);
          return lista;
        });
      }

      setModalAberto(false);
    } catch (err: any) {
      setErro(err?.message || 'Erro ao salvar tarefa no banco de dados.');
    } finally {
      setSalvando(false);
    }
  };

  const moverTarefa = async (id: string, novoStatus: StatusTarefa) => {
    const tarefaAtual = tarefas.find((t) => t._id === id);
    if (!tarefaAtual || tarefaAtual.status === novoStatus) return;

    const listaAtualizada = tarefas.map((t) =>
      t._id === id
        ? { ...t, status: novoStatus, concluida: novoStatus === 'concluida' }
        : t
    );
    setTarefas(listaAtualizada);
    salvarCacheLocal(listaAtualizada);

    if (id.startsWith('local-')) return;

    try {
      const token = obterToken();
      const res = await fetch(`${apiUrl}/api/tarefas/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          status: novoStatus,
          concluida: novoStatus === 'concluida',
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setErro(errData.erro || 'Não foi possível atualizar o status no banco.');
        return;
      }

      const servidorItem = normalizarTarefa(await res.json());
      setTarefas((prev) => {
        const novaLista = prev.map((t) => (t._id === id ? servidorItem : t));
        salvarCacheLocal(novaLista);
        return novaLista;
      });
    } catch {
      setErro('Erro de conexão ao mover tarefa no banco.');
    }
  };

  const handleExcluir = async (id: string) => {
    const filtrada = tarefas.filter((t) => t._id !== id);
    setTarefas(filtrada);
    salvarCacheLocal(filtrada);

    if (id.startsWith('local-')) return;

    try {
      const token = obterToken();
      const res = await fetch(`${apiUrl}/api/tarefas/${id}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setErro(errData.erro || 'Não foi possível excluir a tarefa no banco.');
      }
    } catch {
      setErro('Não foi possível sincronizar a exclusão com o servidor.');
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
    if (colunaHover !== coluna) {
      setColunaHover(coluna);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>, colunaDestino: StatusTarefa) => {
    e.preventDefault();
    const idArrastado = e.dataTransfer.getData('text/plain') || tarefaArrastandoId;
    setColunaHover(null);
    setTarefaArrastandoId(null);

    if (idArrastado) {
      moverTarefa(idArrastado, colunaDestino);
    }
  };

  const tarefasDeHoje = hoje ? tarefas.filter((t) => t.data === hoje) : [];
  const tarefasAtrasadas = hoje
    ? tarefas.filter((t) => t.data < hoje && t.status !== 'concluida')
    : [];
  const concluidasHoje = tarefasDeHoje.filter((t) => t.status === 'concluida').length;
  const percentualHoje =
    tarefasDeHoje.length > 0 ? Math.round((concluidasHoje / tarefasDeHoje.length) * 100) : 0;

  const tarefasFiltradas = useMemo(() => {
    const pesoPrioridade = { alta: 0, media: 1, baixa: 2 };

    return tarefas
      .filter((t) => {
        if (filtroPeriodo === 'hoje') return hoje ? t.data === hoje : true;
        if (filtroPeriodo === 'atrasadas') return hoje ? t.data < hoje && t.status !== 'concluida' : false;
        return true;
      })
      .filter((t) => {
        if (!busca.trim()) return true;
        const termo = busca.toLowerCase();
        return (
          t.titulo.toLowerCase().includes(termo) ||
          (t.descricao && t.descricao.toLowerCase().includes(termo)) ||
          t.categoria.toLowerCase().includes(termo)
        );
      })
      .sort((a, b) => {
        if (a.horario && b.horario && a.horario !== b.horario) {
          return a.horario.localeCompare(b.horario);
        }
        return pesoPrioridade[a.prioridade] - pesoPrioridade[b.prioridade];
      });
  }, [tarefas, filtroPeriodo, busca, hoje]);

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
                <h1 className="text-xl font-bold text-gray-950">Minhas Tarefas</h1>
                <p className="text-xs text-gray-500">
                  Quadro pessoal — apenas você visualiza e gerencia suas tarefas aqui.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Progresso de Hoje */}
              <div className="bg-white border border-gray-200 rounded-xl px-4 py-2.5 shadow-sm min-w-[220px]">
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
                onClick={() => abrirModalNova('a_fazer')}
                className="flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all shadow-md shadow-blue-500/10 active:scale-95 cursor-pointer"
              >
                <Plus size={18} />
                <span>Nova Tarefa</span>
              </button>
            </div>
          </div>

          {erro && (
            <div className="flex items-center gap-2 p-3.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl">
              <AlertTriangle size={18} className="shrink-0" />
              <span>{erro}</span>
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
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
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
                Todas ({tarefas.length})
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

          {/* QUADRO KANBAN (3 COLUNAS) */}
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
                    {/* Cabeçalho da Coluna */}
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

                    {/* Lista de Cards da Coluna */}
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
                              {/* Topo do Card: Grip + Tags + Ações */}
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

                              {/* Título e Descrição */}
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

                              {/* Rodapé do Card: Data/Hora + Setas rápidas de mover */}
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

                                {/* Botões rápidos para mover coluna */}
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

        {/* MODAL COMPACTO CRIAR / EDITAR TAREFA */}
        {modalAberto && (
          <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div
              style={{ maxWidth: '460px' }}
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

                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">
                    Título da Tarefa *
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    placeholder="Ex: Enviar proposta comercial para cliente"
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
                    placeholder="Observações, links ou checklist rápido..."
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
      </div>
    </Navbar>
  );
}