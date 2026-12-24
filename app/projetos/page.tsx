'use client';
import { useState, useEffect, FormEvent, useMemo, useCallback } from 'react';
import {
  FolderPlus,
  Briefcase,
  User,
  Users,
  FileText,
  Layers,
  DollarSign,
  Calendar,
  Clock,
  Plus,
  X,
  Pencil,
  Trash2,
  ShieldAlert,
  CheckCircle,
  Gauge,
} from 'lucide-react';

import Navbar from '../components/navbar';

interface Cliente {
  _id: string;
  nome: string;
  nomeEmpresa?: string | null;
}

interface FuncionarioOption {
  _id: string;
  nome: string;
  cargo?: string;
  email?: string;
}

type StatusProjeto =
  | 'Planejamento'
  | 'Em Desenvolvimento'
  | 'Testes'
  | 'Entregue'
  | 'Pausado';

interface Projeto {
  _id: string;
  clienteId: string;
  clienteNome: string;
  funcionarioIds?: string[];
  funcionariosNomes?: string[];
  funcionarioId?: string;
  funcionarioNome?: string;
  nomeProjeto: string;
  descricao: string;
  categoria: 'Site' | 'App' | 'Sistema' | 'Assessoria' | 'Outros';
  observacao?: string;
  valorTotal: number;
  valorEntrada?: number;
  parcelas?: number;
  dataInicio: string;
  dataFim: string;
  status: StatusProjeto;
  etapaAtual?: string;
  progresso?: number;
}

const STORAGE_FUNCIONARIOS_KEY = '@gtsconect:funcionarios_v1';

const PROGRESSO_POR_STATUS: Record<StatusProjeto, number> = {
  Planejamento: 15,
  'Em Desenvolvimento': 55,
  Testes: 85,
  Entregue: 100,
  Pausado: 30,
};

export default function Projetos() {
  const [projetos, setProjetos] = useState<Projeto[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [funcionarios, setFuncionarios] = useState<FuncionarioOption[]>([]);
  const [modalAberto, setModalAberto] = useState(false);
  const [projetoSendoEditado, setProjetoSendoEditado] = useState<string | null>(null);

  const [usuarioLogado, setUsuarioLogado] = useState<any>(null);
  const [ehAdminGeral, setEhAdminGeral] = useState<boolean>(true);
  const [montado, setMontado] = useState<boolean>(false);

  const [carregandoLista, setCarregandoLista] = useState(false);
  const [erroLista, setErroLista] = useState('');

  // Estados do Formulário
  const [clienteId, setClienteId] = useState('');
  const [funcionarioIds, setFuncionarioIds] = useState<string[]>([]);
  const [nomeProjeto, setNomeProjeto] = useState('');
  const [descricao, setDescricao] = useState('');
  const [categoria, setCategoria] = useState<'Site' | 'App' | 'Sistema' | 'Assessoria' | 'Outros'>('Site');
  const [observacao, setObservacao] = useState('');
  const [valorTotal, setValorTotal] = useState('');
  const [valorEntrada, setValorEntrada] = useState('');
  const [parcelas, setParcelas] = useState('1');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [status, setStatus] = useState<StatusProjeto>('Planejamento');
  const [etapaAtual, setEtapaAtual] = useState('Levantamento de requisitos');
  const [progresso, setProgresso] = useState('15');

  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

  const getAuthHeaders = useCallback(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    return {
      'Content-Type': 'application/json',
      Authorization: token ? `Bearer ${token}` : '',
    };
  }, []);

  const carregarClientes = useCallback(async () => {
    try {
      const res = await fetch(`${apiUrl}/api/clientes`, {
        headers: getAuthHeaders(),
        cache: 'no-store',
      });
      if (res.ok) {
        const dados = await res.json();
        setClientes(Array.isArray(dados) ? dados : dados?.clientes || []);
      }
    } catch (err) {
      console.error('Erro ao buscar clientes para o select:', err);
    }
  }, [apiUrl, getAuthHeaders]);

  const carregarFuncionarios = useCallback(async () => {
    try {
      const cacheRaw = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_FUNCIONARIOS_KEY) : null;
      if (cacheRaw) {
        const parsed = JSON.parse(cacheRaw);
        if (Array.isArray(parsed)) setFuncionarios(parsed);
      }

      const res = await fetch(`${apiUrl}/api/funcionarios`, {
        headers: getAuthHeaders(),
        cache: 'no-store',
      });
      if (res.ok) {
        const dados = await res.json();
        if (Array.isArray(dados)) {
          setFuncionarios(dados);
        }
      }
    } catch (err) {
      console.error('Erro ao buscar funcionários:', err);
    }
  }, [apiUrl, getAuthHeaders]);

  const carregarProjetos = useCallback(async () => {
    setCarregandoLista(true);
    setErroLista('');
    try {
      const res = await fetch(`${apiUrl}/api/projetos`, {
        headers: getAuthHeaders(),
        cache: 'no-store',
      });
      const dados = await res.json().catch(() => null);
      if (!res.ok) {
        setErroLista(dados?.erro || `Falha ao buscar projetos (HTTP ${res.status}).`);
        setProjetos([]);
        return;
      }
      setProjetos(Array.isArray(dados) ? dados : dados?.projetos || []);
    } catch (err) {
      console.error('Erro ao buscar projetos:', err);
      setErroLista('Não foi possível conectar ao servidor de projetos.');
    } finally {
      setCarregandoLista(false);
    }
  }, [apiUrl, getAuthHeaders]);

  useEffect(() => {
    setMontado(true);
    try {
      const raw = localStorage.getItem('@gtsconect:usuario');
      if (raw) {
        const parsed = JSON.parse(raw);
        setUsuarioLogado(parsed);
        const role = String(parsed?.role || parsed?.perfil || 'ADMIN').toUpperCase();
        setEhAdminGeral(role === 'ADMIN' || role === 'SUPER_ADMIN');
      }
    } catch {
      // ignora erro de leitura do storage
    }

    carregarClientes();
    carregarFuncionarios();
    carregarProjetos();
  }, [carregarClientes, carregarFuncionarios, carregarProjetos]);

  const projetosVisiveis = useMemo(() => {
    if (!montado || ehAdminGeral || !usuarioLogado) return projetos;

    const emailUsuario = String(usuarioLogado.email || '').trim().toLowerCase();
    const nomeUsuario = String(usuarioLogado.nome || '').trim().toLowerCase();
    const idUsuario = String(usuarioLogado.id || usuarioLogado._id || '').trim();

    const funcCorrespondente = funcionarios.find(
      (f) =>
        (emailUsuario && f.email && f.email.trim().toLowerCase() === emailUsuario) ||
        (nomeUsuario && f.nome && f.nome.trim().toLowerCase() === nomeUsuario)
    );

    const idsVinculados = new Set([idUsuario, funcCorrespondente?._id].filter(Boolean));
    const nomesVinculados = new Set(
      [nomeUsuario, String(funcCorrespondente?.nome || '').trim().toLowerCase()].filter(Boolean)
    );

    return projetos.filter((proj) => {
      const listaIds = [
        ...(Array.isArray(proj.funcionarioIds) ? proj.funcionarioIds : []),
        ...(proj.funcionarioId ? [proj.funcionarioId] : []),
      ].map(String);

      const listaNomes = [
        ...(Array.isArray(proj.funcionariosNomes) ? proj.funcionariosNomes : []),
        ...(proj.funcionarioNome ? [proj.funcionarioNome] : []),
      ].map((n) => String(n).trim().toLowerCase());

      return (
        listaIds.some((id) => idsVinculados.has(id)) ||
        listaNomes.some((n) => nomesVinculados.has(n))
      );
    });
  }, [montado, projetos, ehAdminGeral, usuarioLogado, funcionarios]);

  const toggleFuncionario = (id: string) => {
    setFuncionarioIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleStatusChange = (novoStatus: StatusProjeto) => {
    setStatus(novoStatus);
    setProgresso(String(PROGRESSO_POR_STATUS[novoStatus]));
  };

  const abrirModalCadastro = () => {
    setProjetoSendoEditado(null);
    setClienteId('');
    setFuncionarioIds([]);
    setNomeProjeto('');
    setDescricao('');
    setCategoria('Site');
    setObservacao('');
    setValorTotal('');
    setValorEntrada('');
    setParcelas('1');
    setDataInicio('');
    setDataFim('');
    setStatus('Planejamento');
    setEtapaAtual('Levantamento de requisitos');
    setProgresso('15');
    setErro('');
    setSucesso('');
    setModalAberto(true);
  };

  const abrirModalEdicao = (projeto: Projeto) => {
    setProjetoSendoEditado(projeto._id);
    setClienteId(projeto.clienteId || '');

    const idsIniciais =
      Array.isArray(projeto.funcionarioIds) && projeto.funcionarioIds.length > 0
        ? projeto.funcionarioIds
        : projeto.funcionarioId
          ? [projeto.funcionarioId]
          : [];
    setFuncionarioIds(idsIniciais);

    setNomeProjeto(projeto.nomeProjeto);
    setDescricao(projeto.descricao);
    setCategoria(projeto.categoria);
    setObservacao(projeto.observacao || '');
    setValorTotal(String(projeto.valorTotal ?? ''));
    setValorEntrada(projeto.valorEntrada ? String(projeto.valorEntrada) : '');
    setParcelas(projeto.parcelas ? String(projeto.parcelas) : '1');
    setDataInicio(projeto.dataInicio ? projeto.dataInicio.split('T')[0] : '');
    setDataFim(projeto.dataFim ? projeto.dataFim.split('T')[0] : '');
    const st = projeto.status || 'Planejamento';
    setStatus(st);
    setEtapaAtual(projeto.etapaAtual || st);
    setProgresso(
      Number.isFinite(Number(projeto.progresso))
        ? String(projeto.progresso)
        : String(PROGRESSO_POR_STATUS[st])
    );
    setErro('');
    setSucesso('');
    setModalAberto(true);
  };

  const handleSalvar = async (e: FormEvent) => {
    e.preventDefault();
    setErro('');
    setSucesso('');

    if (!clienteId) {
      setErro('Por favor, selecione um cliente cadastrado.');
      return;
    }

    const clienteSelecionado = clientes.find((c) => c._id === clienteId);
    const selecionados = funcionarios.filter((f) => funcionarioIds.includes(f._id));
    const nomesSelecionados = selecionados.map((f) => f.nome);
    const pctNum = Math.max(0, Math.min(100, Number(progresso) || 0));

    const ehEdicao = !!projetoSendoEditado;
    const urlFinal = ehEdicao
      ? `${apiUrl}/api/projetos/${projetoSendoEditado}`
      : `${apiUrl}/api/projetos`;
    const metodo = ehEdicao ? 'PUT' : 'POST';

    try {
      const res = await fetch(urlFinal, {
        method: metodo,
        headers: getAuthHeaders(),
        body: JSON.stringify({
          clienteId,
          clienteNome: clienteSelecionado?.nome || '',
          funcionarioIds,
          funcionariosNomes: nomesSelecionados,
          funcionarioId: funcionarioIds[0] || null,
          funcionarioNome: nomesSelecionados[0] || null,
          nomeProjeto,
          descricao,
          categoria,
          observacao: observacao || null,
          valorTotal: Number(valorTotal),
          valorEntrada: valorEntrada ? Number(valorEntrada) : null,
          parcelas: parcelas ? Number(parcelas) : null,
          dataInicio,
          dataFim,
          status,
          etapaAtual: etapaAtual.trim() || status,
          progresso: pctNum,
        }),
      });

      const dados = await res.json();

      if (!res.ok) {
        throw new Error(dados.erro || 'Falha ao salvar dados do projeto.');
      }

      setSucesso(ehEdicao ? 'Projeto atualizado com sucesso!' : 'Projeto criado com sucesso!');

      setTimeout(() => {
        setModalAberto(false);
        setSucesso('');
        setProjetoSendoEditado(null);
      }, 1200);

      carregarProjetos();
    } catch (err: any) {
      setErro(err.message || 'Erro de conexão com o servidor.');
    }
  };

  const handleExcluir = async (id: string) => {
    if (!window.confirm('Deseja realmente excluir este projeto permanentemente?')) {
      return;
    }

    try {
      const res = await fetch(`${apiUrl}/api/projetos/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });

      if (!res.ok) {
        const dados = await res.json();
        throw new Error(dados.erro || 'Não foi possível excluir o projeto.');
      }

      carregarProjetos();
    } catch (err: any) {
      alert(err.message || 'Erro ao tentar deletar o projeto.');
    }
  };

  const obterEquipeDoProjeto = (proj: Projeto): string[] => {
    if (Array.isArray(proj.funcionariosNomes) && proj.funcionariosNomes.length > 0) {
      return proj.funcionariosNomes;
    }
    if (proj.funcionarioNome) return [proj.funcionarioNome];
    if (Array.isArray(proj.funcionarioIds) && proj.funcionarioIds.length > 0) {
      return proj.funcionarioIds
        .map((id) => funcionarios.find((f) => f._id === id)?.nome)
        .filter((n): n is string => Boolean(n));
    }
    return [];
  };

  const subtituloPagina = !montado
    ? 'Controle escopos, categorias, equipe alocada, prazos e financeiro.'
    : ehAdminGeral
      ? 'Controle escopos, categorias, equipe alocada, prazos e financeiro.'
      : 'Seus projetos vinculados para desenvolvimento e acompanhamento.';

  const tituloLista =
    !montado || ehAdminGeral
      ? `Projetos Ativos (${projetosVisiveis.length})`
      : `Meus Projetos (${projetosVisiveis.length})`;

  return (
    <Navbar>
      <div className="w-full min-h-screen bg-gray-50 p-6 md:p-8">
        <div className="max-w-full mx-auto space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-gray-200 pb-5">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-md shadow-blue-500/10">
                <Briefcase size={24} />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-950">Gerenciamento de Projetos</h1>
                <p className="text-xs text-gray-500">{subtituloPagina}</p>
              </div>
            </div>

            {montado && ehAdminGeral && (
              <button
                onClick={abrirModalCadastro}
                className="flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all shadow-md shadow-blue-500/10 active:scale-95 cursor-pointer"
              >
                <Plus size={18} />
                <span>Criar Novo Projeto</span>
              </button>
            )}
          </div>

          {modalAberto && (
            <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto">
              <div className="bg-white w-full max-w-4xl rounded-2xl border border-gray-200 shadow-2xl overflow-hidden my-8">
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50">
                  <h2 className="text-base font-bold text-gray-950 flex items-center gap-2">
                    <FolderPlus size={16} className="text-blue-600" />
                    {projetoSendoEditado ? 'Editar Cadastro do Projeto' : 'Cadastrar Novo Projeto'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setModalAberto(false)}
                    className="p-1.5 hover:bg-gray-200 rounded-lg text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleSalvar} className="p-6 space-y-6">
                  {erro && (
                    <div className="flex items-center gap-2 p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl">
                      <ShieldAlert size={16} className="shrink-0" />
                      <span>{erro}</span>
                    </div>
                  )}
                  {sucesso && (
                    <div className="flex items-center gap-2 p-3 text-sm text-green-700 bg-green-50 border border-green-200 rounded-xl">
                      <CheckCircle size={16} className="shrink-0" />
                      <span>{sucesso}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-blue-600">
                        Escopo, Cliente & Equipe
                      </h3>

                      <div>
                        <label className="text-xs font-medium text-gray-600">Selecionar Cliente *</label>
                        <div className="relative mt-1">
                          <User size={14} className="absolute left-3 top-3.5 text-gray-400" />
                          <select
                            required
                            className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-sm appearance-none"
                            value={clienteId}
                            onChange={(e) => setClienteId(e.target.value)}
                          >
                            <option value="">Selecione o dono do projeto...</option>
                            {clientes.map((c) => (
                              <option key={c._id} value={c._id}>
                                {c.nome} {c.nomeEmpresa ? `(${c.nomeEmpresa})` : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-gray-600 flex items-center gap-1.5 mb-1.5">
                          <Users size={13} className="text-blue-600" />
                          <span>Funcionário(s) Participando do Projeto</span>
                        </label>
                        {funcionarios.length === 0 ? (
                          <p className="text-xs text-gray-400 bg-gray-50 border border-gray-200 rounded-xl p-2.5">
                            Nenhum funcionário cadastrado ainda.
                          </p>
                        ) : (
                          <div className="max-h-32 overflow-y-auto bg-gray-50 border border-gray-200 rounded-xl p-2.5 space-y-1.5">
                            {funcionarios.map((func) => {
                              const marcado = funcionarioIds.includes(func._id);
                              return (
                                <label
                                  key={func._id}
                                  className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg hover:bg-white cursor-pointer text-xs"
                                >
                                  <span className="flex items-center gap-2 text-gray-800 font-medium">
                                    <input
                                      type="checkbox"
                                      checked={marcado}
                                      onChange={() => toggleFuncionario(func._id)}
                                      className="rounded accent-blue-600 cursor-pointer"
                                    />
                                    <span>{func.nome}</span>
                                  </span>
                                  {func.cargo && (
                                    <span className="text-[11px] text-gray-400">{func.cargo}</span>
                                  )}
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="text-xs font-medium text-gray-600">Nome do Projeto *</label>
                        <div className="relative mt-1">
                          <FileText size={14} className="absolute left-3 top-3.5 text-gray-400" />
                          <input
                            type="text"
                            required
                            className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-sm"
                            placeholder="Ex: App Delivery GTS"
                            value={nomeProjeto}
                            onChange={(e) => setNomeProjeto(e.target.value)}
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-gray-600">
                          O que é o projeto (Descrição) *
                        </label>
                        <textarea
                          required
                          rows={3}
                          className="w-full mt-1 p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-sm resize-none"
                          placeholder="Detalhes sobre as funcionalidades..."
                          value={descricao}
                          onChange={(e) => setDescricao(e.target.value)}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs font-medium text-gray-600">Categoria *</label>
                          <div className="relative mt-1">
                            <Layers size={14} className="absolute left-3 top-3.5 text-gray-400" />
                            <select
                              className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-sm appearance-none"
                              value={categoria}
                              onChange={(e) => setCategoria(e.target.value as any)}
                            >
                              <option value="Site">Site</option>
                              <option value="App">App</option>
                              <option value="Sistema">Sistema</option>
                              <option value="Assessoria">Assessoria</option>
                              <option value="Outros">Outros</option>
                            </select>
                          </div>
                        </div>
                        <div>
                          <label className="text-xs font-medium text-gray-600">Andamento (Status) *</label>
                          <div className="relative mt-1">
                            <Clock size={14} className="absolute left-3 top-3.5 text-gray-400" />
                            <select
                              className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-sm appearance-none"
                              value={status}
                              onChange={(e) => handleStatusChange(e.target.value as StatusProjeto)}
                            >
                              <option value="Planejamento">Planejamento</option>
                              <option value="Em Desenvolvimento">Em Desenvolvimento</option>
                              <option value="Testes">Testes</option>
                              <option value="Entregue">Entregue</option>
                              <option value="Pausado">Pausado</option>
                            </select>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs font-medium text-gray-600">Etapa Atual (App)</label>
                          <input
                            type="text"
                            className="w-full mt-1 px-3.5 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-sm"
                            placeholder="Ex: Páginas internas"
                            value={etapaAtual}
                            onChange={(e) => setEtapaAtual(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-gray-600 flex items-center gap-1">
                            <Gauge size={13} className="text-blue-600" /> Progresso (%)
                          </label>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            className="w-full mt-1 px-3.5 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-sm"
                            value={progresso}
                            onChange={(e) => setProgresso(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-purple-600">
                        Prazos & Valores
                      </h3>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs font-medium text-gray-600">Data de Início *</label>
                          <div className="relative mt-1">
                            <Calendar size={14} className="absolute left-3 top-3.5 text-gray-400" />
                            <input
                              type="date"
                              required
                              className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-sm"
                              value={dataInicio}
                              onChange={(e) => setDataInicio(e.target.value)}
                            />
                          </div>
                        </div>
                        <div>
                          <label className="text-xs font-medium text-gray-600">Previsão de Entrega *</label>
                          <div className="relative mt-1">
                            <Calendar size={14} className="absolute left-3 top-3.5 text-gray-400" />
                            <input
                              type="date"
                              required
                              className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-sm"
                              value={dataFim}
                              onChange={(e) => setDataFim(e.target.value)}
                            />
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-gray-600">Valor Total do Projeto *</label>
                        <div className="relative mt-1">
                          <DollarSign size={14} className="absolute left-3 top-3.5 text-gray-400" />
                          <input
                            type="number"
                            required
                            className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-sm"
                            placeholder="Ex: 5000"
                            value={valorTotal}
                            onChange={(e) => setValorTotal(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs font-medium text-gray-600">Valor de Entrada</label>
                          <div className="relative mt-1">
                            <DollarSign size={14} className="absolute left-3 top-3.5 text-gray-400" />
                            <input
                              type="number"
                              className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-sm"
                              placeholder="Ex: 1500"
                              value={valorEntrada}
                              onChange={(e) => setValorEntrada(e.target.value)}
                            />
                          </div>
                        </div>
                        <div>
                          <label className="text-xs font-medium text-gray-600">Nº Parcelas</label>
                          <input
                            type="number"
                            min="1"
                            className="w-full mt-1 px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-sm"
                            placeholder="Ex: 3"
                            value={parcelas}
                            onChange={(e) => setParcelas(e.target.value)}
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-gray-600">Observações (OBS)</label>
                        <textarea
                          rows={2}
                          className="w-full mt-1 p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 text-sm resize-none"
                          placeholder="Notas importantes..."
                          value={observacao}
                          onChange={(e) => setObservacao(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => setModalAberto(false)}
                      className="px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100 rounded-xl transition-all cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all shadow-md shadow-blue-500/10 cursor-pointer"
                    >
                      {projetoSendoEditado ? 'Salvar Alterações' : 'Salvar Projeto'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          <div className="space-y-4">
            <h2 className="text-base font-bold text-gray-950">{tituloLista}</h2>

            {erroLista && (
              <div className="flex items-center gap-2 p-3.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl">
                <ShieldAlert size={16} className="shrink-0" />
                <span>{erroLista}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {projetosVisiveis.map((proj) => {
                const equipe = obterEquipeDoProjeto(proj);
                const pct = Math.max(0, Math.min(100, Number(proj.progresso ?? PROGRESSO_POR_STATUS[proj.status] ?? 0)));

                return (
                  <div
                    key={proj._id}
                    className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-4 hover:border-blue-500 transition-all hover:shadow-md flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-700 bg-blue-50 rounded-md border border-blue-100">
                            {proj.categoria}
                          </span>
                          <h3 className="font-bold text-gray-950 text-base mt-1.5">{proj.nomeProjeto}</h3>
                          <p className="text-xs text-gray-400 font-medium flex items-center gap-1 mt-0.5">
                            <User size={12} /> {proj.clienteNome || 'Cliente não vinculado'}
                          </p>
                        </div>

                        {montado && ehAdminGeral && (
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              onClick={() => abrirModalEdicao(proj)}
                              title="Editar Projeto"
                              className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              onClick={() => handleExcluir(proj._id)}
                              title="Excluir Projeto"
                              className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-gray-500">
                          <span>Etapa: {proj.etapaAtual || proj.status}</span>
                          <span className="font-bold text-gray-800">{pct}%</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-gray-100 overflow-hidden">
                          <div className="h-full bg-blue-600 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-gray-500 inline-flex items-center gap-1">
                          <Users size={12} className="text-blue-600" /> Equipe:
                        </span>
                        {equipe.length > 0 ? (
                          equipe.map((nomeFunc, idx) => (
                            <span
                              key={`${proj._id}-func-${idx}`}
                              className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-blue-50 text-blue-700 border border-blue-100"
                            >
                              {nomeFunc}
                            </span>
                          ))
                        ) : (
                          <span className="text-[11px] text-gray-400">Não atribuído</span>
                        )}
                      </div>

                      <p className="text-xs text-gray-600 line-clamp-2 leading-relaxed">
                        {proj.descricao}
                      </p>

                      <div className="bg-gray-50 border border-gray-100 p-3 rounded-xl grid grid-cols-2 gap-2 text-center">
                        <div>
                          <p className="text-[10px] uppercase font-bold text-gray-400">Início</p>
                          <p className="text-xs font-semibold text-gray-700 mt-0.5">
                            {proj.dataInicio ? new Date(proj.dataInicio).toLocaleDateString('pt-BR') : '-'}
                          </p>
                        </div>
                        <div className="border-l border-gray-200">
                          <p className="text-[10px] uppercase font-bold text-gray-400">Entrega</p>
                          <p className="text-xs font-semibold text-gray-700 mt-0.5">
                            {proj.dataFim ? new Date(proj.dataFim).toLocaleDateString('pt-BR') : '-'}
                          </p>
                        </div>
                      </div>

                      {proj.observacao && (
                        <div className="text-[11px] bg-slate-50 border border-slate-100 text-slate-600 p-2 rounded-lg">
                          <strong>OBS:</strong> {proj.observacao}
                        </div>
                      )}
                    </div>

                    <div className="border-t border-gray-100 pt-4 flex items-center justify-between gap-2">
                      {montado && ehAdminGeral ? (
                        <div>
                          <p className="text-[10px] uppercase font-bold text-gray-400">Valor Total</p>
                          <p className="text-sm font-extrabold text-gray-950">
                            R$ {Number(proj.valorTotal || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                          </p>
                        </div>
                      ) : (
                        <div>
                          <p className="text-[10px] uppercase font-bold text-gray-400">Andamento</p>
                          <p className="text-xs font-semibold text-gray-600">Acesso operacional</p>
                        </div>
                      )}

                      <span className="px-3 py-1 text-xs font-bold rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                        {proj.status}
                      </span>
                    </div>
                  </div>
                );
              })}

              {projetosVisiveis.length === 0 && !erroLista && (
                <div className="col-span-full text-center py-12 bg-white border border-gray-200 rounded-2xl text-gray-400 text-xs font-medium">
                  {carregandoLista
                    ? 'Carregando projetos...'
                    : ehAdminGeral
                      ? 'Nenhum projeto cadastrado no momento. Clique em "Criar Novo Projeto" para começar!'
                      : 'Nenhum projeto vinculado ao seu usuário no momento.'}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </Navbar>
  );
}