'use client';

import React, { useCallback, useEffect, useMemo, useState, FormEvent } from 'react';
import Navbar, {
  PerfilUsuario,
  ROTAS_DESENVOLVEDOR,
  ROTAS_GERENTE,
} from '../components/navbar';
import {
  Users,
  Plus,
  Search,
  Pencil,
  Trash2,
  FolderKanban,
  Briefcase,
  Mail,
  Phone,
  Calendar,
  CheckCircle2,
  Clock,
  PauseCircle,
  X,
  Loader2,
  AlertTriangle,
  TrendingUp,
  Lock,
  ShieldCheck,
  KeyRound,
} from 'lucide-react';

export type StatusFuncionario = 'ativo' | 'ferias' | 'inativo';
export type StatusProjeto = 'em_andamento' | 'aguardando' | 'pausado' | 'concluido';

export interface ProjetoFuncionario {
  _id: string;
  nome: string;
  cliente?: string;
  descricao?: string;
  progresso: number; // 0 a 100
  status: StatusProjeto;
  prazo?: string; // YYYY-MM-DD
}

export interface Funcionario {
  _id: string;
  nome: string;
  cargo: string;
  email?: string;
  telefone?: string;
  status: StatusFuncionario;
  dataAdmissao?: string;
  observacoes?: string;
  perfilAcesso?: PerfilUsuario;
  permissoes?: string[];
  temAcessoSistema?: boolean;
  projetos: ProjetoFuncionario[];
}

const STORAGE_FUNCIONARIOS_KEY = '@gtsconect:funcionarios_v1';

const CARGOS_SUGERIDOS = [
  'Desenvolvedor Full-Stack',
  'Desenvolvedor Front-End',
  'Desenvolvedor Back-End',
  'UI/UX Designer',
  'Gerente Operacional',
  'Gerente de Projetos',
  'Comercial / SDR',
  'Suporte Técnico',
];

const TELAS_SISTEMA = [
  { rota: '/dashboard', nome: 'Dashboard' },
  { rota: '/clientes', nome: 'Clientes' },
  { rota: '/funcionarios', nome: 'Funcionários' },
  { rota: '/projetos', nome: 'Projetos' },
  { rota: '/mensalidades', nome: 'Mensalidades' },
  { rota: '/prospeccao', nome: 'Prospecção' },
  { rota: '/pipeline', nome: 'Pipeline' },
  { rota: '/whatsapp', nome: 'WhatsApp' },
  { rota: '/email', nome: 'E-mail' },
  { rota: '/agendamentos', nome: 'Agendamentos' },
  { rota: '/tarefas', nome: 'Tarefas' },
  { rota: '/financeiro', nome: 'Financeiro' },
  { rota: '/configuracao', nome: 'Minha Conta' },
];

function rotasPadraoPorPerfil(perfil: PerfilUsuario): string[] {
  if (perfil === 'desenvolvedor') return [...ROTAS_DESENVOLVEDOR];
  if (perfil === 'gerente') return [...ROTAS_GERENTE];
  return TELAS_SISTEMA.map((t) => t.rota);
}

function formatarTelefone(tel?: string) {
  if (!tel) return '';
  const digits = tel.replace(/\D/g, '');
  if (digits.length === 11) {
    return digits.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
  }
  if (digits.length === 10) {
    return digits.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3');
  }
  return tel;
}

function formatarDataBR(iso?: string) {
  if (!iso) return '—';
  const partes = iso.split('T')[0].split('-');
  if (partes.length !== 3) return iso;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

export default function FuncionariosPage() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  const getAuthHeaders = useCallback((isJson = true): HeadersInit => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    const headers: Record<string, string> = {};
    if (isJson) headers['Content-Type'] = 'application/json';
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  }, []);

  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [avisoSucesso, setAvisoSucesso] = useState('');

  // Filtros
  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<'todos' | StatusFuncionario>('todos');

  // Modal de Funcionário + Acesso ao Sistema (Criar / Editar)
  const [modalFuncAberto, setModalFuncAberto] = useState(false);
  const [editandoFuncId, setEditandoFuncId] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [cargo, setCargo] = useState('Desenvolvedor Full-Stack');
  const [email, setEmail] = useState('');
  const [telefone, setTelefone] = useState('');
  const [statusFunc, setStatusFunc] = useState<StatusFuncionario>('ativo');
  const [dataAdmissao, setDataAdmissao] = useState('');
  const [observacoes, setObservacoes] = useState('');

  // Campos de Acesso ao Sistema
  const [criarAcessoSistema, setCriarAcessoSistema] = useState(true);
  const [perfilAcesso, setPerfilAcesso] = useState<PerfilUsuario>('desenvolvedor');
  const [senhaAcesso, setSenhaAcesso] = useState('');
  const [permissoesSelecionadas, setPermissoesSelecionadas] = useState<string[]>(
    ROTAS_DESENVOLVEDOR
  );

  // Modal de Projeto do Funcionário (Criar / Editar)
  const [modalProjAberto, setModalProjAberto] = useState(false);
  const [funcAlvoProjeto, setFuncAlvoProjeto] = useState<Funcionario | null>(null);
  const [editandoProjId, setEditandoProjId] = useState<string | null>(null);
  const [projNome, setProjNome] = useState('');
  const [projCliente, setProjCliente] = useState('');
  const [projDescricao, setProjDescricao] = useState('');
  const [projProgresso, setProjProgresso] = useState<number>(0);
  const [projStatus, setProjStatus] = useState<StatusProjeto>('em_andamento');
  const [projPrazo, setProjPrazo] = useState('');

  const salvarCacheLocal = (lista: Funcionario[]) => {
    try {
      localStorage.setItem(STORAGE_FUNCIONARIOS_KEY, JSON.stringify(lista));
    } catch {
      // ignora erro de storage
    }
  };

  const carregarFuncionarios = useCallback(async () => {
    setCarregando(true);
    try {
      setErro('');
      const cacheRaw = localStorage.getItem(STORAGE_FUNCIONARIOS_KEY);
      if (cacheRaw) {
        const parsed = JSON.parse(cacheRaw);
        if (Array.isArray(parsed)) {
          setFuncionarios(parsed);
        }
      }

      const res = await fetch(`${apiUrl}/api/funcionarios`, {
        headers: getAuthHeaders(false),
      });

      if (res.status === 401 || res.status === 403) {
        window.location.href = '/';
        return;
      }

      if (res.ok) {
        const lista = await res.json();
        if (Array.isArray(lista)) {
          const normalizada: Funcionario[] = lista.map((f) => ({
            ...f,
            projetos: Array.isArray(f.projetos) ? f.projetos : [],
          }));
          setFuncionarios(normalizada);
          salvarCacheLocal(normalizada);
        }
      }
    } catch {
      // Mantém cache local enquanto o back-end não estiver conectado
    } finally {
      setCarregando(false);
    }
  }, [apiUrl, getAuthHeaders]);

  useEffect(() => {
    carregarFuncionarios();
  }, [carregarFuncionarios]);

  // Métricas gerais
  const metricas = useMemo(() => {
    const ativos = funcionarios.filter((f) => f.status === 'ativo').length;
    const todosProjetos = funcionarios.flatMap((f) => f.projetos || []);
    const emAndamento = todosProjetos.filter((p) => p.status === 'em_andamento').length;
    const concluidos = todosProjetos.filter((p) => p.status === 'concluido').length;
    const mediaProgresso =
      todosProjetos.length > 0
        ? Math.round(
            todosProjetos.reduce((acc, p) => acc + (Number(p.progresso) || 0), 0) /
              todosProjetos.length
          )
        : 0;

    return {
      totalFuncionarios: funcionarios.length,
      ativos,
      totalProjetos: todosProjetos.length,
      emAndamento,
      concluidos,
      mediaProgresso,
    };
  }, [funcionarios]);

  const funcionariosFiltrados = useMemo(() => {
    return funcionarios
      .filter((f) => (filtroStatus === 'todos' ? true : f.status === filtroStatus))
      .filter((f) => {
        if (!busca.trim()) return true;
        const termo = busca.toLowerCase();
        const bateFunc =
          f.nome.toLowerCase().includes(termo) ||
          f.cargo.toLowerCase().includes(termo) ||
          (f.email && f.email.toLowerCase().includes(termo));
        const bateProjeto = (f.projetos || []).some(
          (p) =>
            p.nome.toLowerCase().includes(termo) ||
            (p.cliente && p.cliente.toLowerCase().includes(termo))
        );
        return bateFunc || bateProjeto;
      });
  }, [funcionarios, filtroStatus, busca]);

  const handleAlterarPerfilAcesso = (novoPerfil: PerfilUsuario) => {
    setPerfilAcesso(novoPerfil);
    setPermissoesSelecionadas(rotasPadraoPorPerfil(novoPerfil));
  };

  const togglePermissaoRota = (rota: string) => {
    if (rota === '/dashboard') return;
    setPermissoesSelecionadas((prev) =>
      prev.includes(rota) ? prev.filter((r) => r !== rota) : [...prev, rota]
    );
  };

  // Abrir modal de funcionário
  const abrirModalNovoFuncionario = () => {
    setEditandoFuncId(null);
    setNome('');
    setCargo('Desenvolvedor Full-Stack');
    setEmail('');
    setTelefone('');
    setStatusFunc('ativo');
    setDataAdmissao('');
    setObservacoes('');
    setCriarAcessoSistema(true);
    setPerfilAcesso('desenvolvedor');
    setSenhaAcesso('');
    setPermissoesSelecionadas([...ROTAS_DESENVOLVEDOR]);
    setModalFuncAberto(true);
  };

  const abrirModalEditarFuncionario = (f: Funcionario) => {
    const perfilInicial: PerfilUsuario = f.perfilAcesso || 'desenvolvedor';
    setEditandoFuncId(f._id);
    setNome(f.nome);
    setCargo(f.cargo);
    setEmail(f.email || '');
    setTelefone(f.telefone || '');
    setStatusFunc(f.status);
    setDataAdmissao(f.dataAdmissao ? f.dataAdmissao.split('T')[0] : '');
    setObservacoes(f.observacoes || '');
    setCriarAcessoSistema(f.temAcessoSistema ?? Boolean(f.email));
    setPerfilAcesso(perfilInicial);
    setSenhaAcesso('');
    setPermissoesSelecionadas(
      Array.isArray(f.permissoes) && f.permissoes.length > 0
        ? f.permissoes
        : rotasPadraoPorPerfil(perfilInicial)
    );
    setModalFuncAberto(true);
  };

  const handleSalvarFuncionario = async (e: FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || !cargo.trim()) return;

    if (criarAcessoSistema && !email.trim()) {
      setErro('Informe o e-mail de acesso para liberar o login do funcionário.');
      return;
    }

    if (criarAcessoSistema && !editandoFuncId && !senhaAcesso.trim()) {
      setErro('Defina uma senha inicial para o acesso do funcionário.');
      return;
    }

    setSalvando(true);
    setErro('');
    setAvisoSucesso('');

    let nomeEmpresaAtual = 'GTS CONECT';
    try {
      const usuarioLogadoRaw = localStorage.getItem('@gtsconect:usuario');
      if (usuarioLogadoRaw) {
        const u = JSON.parse(usuarioLogadoRaw);
        if (u?.nomeEmpresa) nomeEmpresaAtual = u.nomeEmpresa;
      }
    } catch {
      // mantém padrão
    }

    const payload = {
      nome: nome.trim(),
      cargo: cargo.trim(),
      email: email.trim(),
      telefone: telefone.trim(),
      status: statusFunc,
      dataAdmissao: dataAdmissao || undefined,
      observacoes: observacoes.trim(),
      temAcessoSistema: criarAcessoSistema,
      perfilAcesso,
      role: perfilAcesso,
      permissoes: permissoesSelecionadas,
      ...(senhaAcesso.trim() ? { senha: senhaAcesso.trim() } : {}),
    };

    try {
      if (criarAcessoSistema && email.trim() && senhaAcesso.trim()) {
        try {
          await fetch(`${apiUrl}/api/registrar`, {
            method: 'POST',
            headers: getAuthHeaders(true),
            body: JSON.stringify({
              nome: nome.trim(),
              nomeEmpresa: nomeEmpresaAtual,
              email: email.trim(),
              senha: senhaAcesso.trim(),
              role: perfilAcesso,
              perfil: perfilAcesso,
              setor: perfilAcesso,
              permissoes: permissoesSelecionadas,
            }),
          });
        } catch {
          // segue normalmente
        }
      }

      if (editandoFuncId) {
        setFuncionarios((prev) => {
          const lista = prev.map((f) =>
            f._id === editandoFuncId ? { ...f, ...payload } : f
          );
          salvarCacheLocal(lista);
          return lista;
        });

        if (!editandoFuncId.startsWith('local-')) {
          const res = await fetch(`${apiUrl}/api/funcionarios/${editandoFuncId}`, {
            method: 'PUT',
            headers: getAuthHeaders(true),
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const atualizado = await res.json();
            setFuncionarios((prev) => {
              const lista = prev.map((f) =>
                f._id === editandoFuncId
                  ? { ...atualizado, projetos: atualizado.projetos || f.projetos }
                  : f
              );
              salvarCacheLocal(lista);
              return lista;
            });
          }
        }
        setAvisoSucesso(`Dados e permissões de ${nome.trim()} atualizados!`);
      } else {
        const res = await fetch(`${apiUrl}/api/funcionarios`, {
          method: 'POST',
          headers: getAuthHeaders(true),
          body: JSON.stringify({ ...payload, projetos: [] }),
        });

        if (res.ok) {
          const criado = await res.json();
          const novoItem: Funcionario = {
            ...criado,
            perfilAcesso: criado.perfilAcesso || perfilAcesso,
            permissoes: criado.permissoes || permissoesSelecionadas,
            temAcessoSistema: criado.temAcessoSistema ?? criarAcessoSistema,
            projetos: criado.projetos || [],
          };
          setFuncionarios((prev) => {
            const lista = [novoItem, ...prev];
            salvarCacheLocal(lista);
            return lista;
          });
        } else {
          const localItem: Funcionario = {
            _id: `local-${Date.now()}`,
            ...payload,
            projetos: [],
          };
          setFuncionarios((prev) => {
            const lista = [localItem, ...prev];
            salvarCacheLocal(lista);
            return lista;
          });
        }

        if (criarAcessoSistema) {
          setAvisoSucesso(
            `Funcionário ${nome.trim()} cadastrado com acesso (${perfilAcesso.toUpperCase()})!`
          );
        }
      }

      setModalFuncAberto(false);
    } catch {
      if (!editandoFuncId) {
        const localItem: Funcionario = {
          _id: `local-${Date.now()}`,
          ...payload,
          projetos: [],
        };
        setFuncionarios((prev) => {
          const lista = [localItem, ...prev];
          salvarCacheLocal(lista);
          return lista;
        });
      }
      setModalFuncAberto(false);
    } finally {
      setSalvando(false);
    }
  };

  const handleExcluirFuncionario = async (id: string) => {
    const filtrada = funcionarios.filter((f) => f._id !== id);
    setFuncionarios(filtrada);
    salvarCacheLocal(filtrada);

    if (id.startsWith('local-')) return;

    try {
      await fetch(`${apiUrl}/api/funcionarios/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(false),
      });
    } catch {
      setErro('Não foi possível sincronizar a exclusão com o servidor.');
    }
  };

  // Gerenciamento de Projetos do Funcionário
  const abrirModalNovoProjeto = (f: Funcionario) => {
    setFuncAlvoProjeto(f);
    setEditandoProjId(null);
    setProjNome('');
    setProjCliente('');
    setProjDescricao('');
    setProjProgresso(0);
    setProjStatus('em_andamento');
    setProjPrazo('');
    setModalProjAberto(true);
  };

  const abrirModalEditarProjeto = (f: Funcionario, p: ProjetoFuncionario) => {
    setFuncAlvoProjeto(f);
    setEditandoProjId(p._id);
    setProjNome(p.nome);
    setProjCliente(p.cliente || '');
    setProjDescricao(p.descricao || '');
    setProjProgresso(Number(p.progresso) || 0);
    setProjStatus(p.status);
    setProjPrazo(p.prazo ? p.prazo.split('T')[0] : '');
    setModalProjAberto(true);
  };

  const sincronizarProjetosNoServidor = async (
    funcionarioId: string,
    novosProjetos: ProjetoFuncionario[]
  ) => {
    setFuncionarios((prev) => {
      const lista = prev.map((f) =>
        f._id === funcionarioId ? { ...f, projetos: novosProjetos } : f
      );
      salvarCacheLocal(lista);
      return lista;
    });

    if (funcionarioId.startsWith('local-')) return;

    try {
      const res = await fetch(`${apiUrl}/api/funcionarios/${funcionarioId}`, {
        method: 'PUT',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ projetos: novosProjetos }),
      });

      if (res.ok) {
        const atualizado = await res.json();
        setFuncionarios((prev) => {
          const lista = prev.map((f) => (f._id === funcionarioId ? atualizado : f));
          salvarCacheLocal(lista);
          return lista;
        });
      }
    } catch {
      // mantém estado local
    }
  };

  const handleSalvarProjeto = async (e: FormEvent) => {
    e.preventDefault();
    if (!funcAlvoProjeto || !projNome.trim()) return;

    setSalvando(true);
    const progressoAjustado =
      projStatus === 'concluido' ? 100 : Math.min(100, Math.max(0, Number(projProgresso) || 0));
    const statusAjustado: StatusProjeto =
      progressoAjustado === 100 && projStatus !== 'concluido' ? 'concluido' : projStatus;

    const dadosProjeto: ProjetoFuncionario = {
      _id: editandoProjId || `proj-${Date.now()}`,
      nome: projNome.trim(),
      cliente: projCliente.trim(),
      descricao: projDescricao.trim(),
      progresso: progressoAjustado,
      status: statusAjustado,
      prazo: projPrazo || undefined,
    };

    const projetosAtuais = funcAlvoProjeto.projetos || [];
    const novosProjetos = editandoProjId
      ? projetosAtuais.map((p) => (p._id === editandoProjId ? dadosProjeto : p))
      : [dadosProjeto, ...projetosAtuais];

    await sincronizarProjetosNoServidor(funcAlvoProjeto._id, novosProjetos);
    setSalvando(false);
    setModalProjAberto(false);
  };

  const handleAtualizarProgressoRapido = async (
    f: Funcionario,
    projetoId: string,
    novoProgresso: number
  ) => {
    const pClamped = Math.min(100, Math.max(0, novoProgresso));
    const novosProjetos = (f.projetos || []).map((p) =>
      p._id === projetoId
        ? {
            ...p,
            progresso: pClamped,
            status:
              pClamped === 100
                ? ('concluido' as StatusProjeto)
                : p.status === 'concluido'
                  ? ('em_andamento' as StatusProjeto)
                  : p.status,
          }
        : p
    );
    await sincronizarProjetosNoServidor(f._id, novosProjetos);
  };

  const handleExcluirProjeto = async (f: Funcionario, projetoId: string) => {
    const novosProjetos = (f.projetos || []).filter((p) => p._id !== projetoId);
    await sincronizarProjetosNoServidor(f._id, novosProjetos);
  };

  const badgeStatusFunc = (s: StatusFuncionario) => {
    if (s === 'ativo') {
      return (
        <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
          Ativo
        </span>
      );
    }
    if (s === 'ferias') {
      return (
        <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-amber-50 text-amber-700 border border-amber-200">
          Férias
        </span>
      );
    }
    return (
      <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-gray-100 text-gray-600 border border-gray-200">
        Inativo
      </span>
    );
  };

  const badgePerfilAcesso = (perfil?: PerfilUsuario) => {
    if (!perfil) return null;
    if (perfil === 'admin') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-full bg-purple-50 text-purple-700 border border-purple-200">
          <ShieldCheck size={10} /> Admin
        </span>
      );
    }
    if (perfil === 'gerente') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
          <KeyRound size={10} /> Gerente
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-full bg-blue-50 text-blue-700 border border-blue-200">
        <KeyRound size={10} /> Dev
      </span>
    );
  };

  const badgeStatusProjeto = (s: StatusProjeto) => {
    if (s === 'concluido') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 size={10} /> Concluído
        </span>
      );
    }
    if (s === 'pausado') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-md bg-amber-50 text-amber-700 border border-amber-200">
          <PauseCircle size={10} /> Pausado
        </span>
      );
    }
    if (s === 'aguardando') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-md bg-slate-100 text-slate-700 border border-slate-200">
          <Clock size={10} /> Aguardando
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-md bg-blue-50 text-blue-700 border border-blue-200">
        <TrendingUp size={10} /> Em Andamento
      </span>
    );
  };

  return (
    <Navbar>
      <div className="w-full min-h-screen bg-slate-50 p-6 md:p-8">
        <div className="w-full space-y-6">
          {/* Cabeçalho */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-5">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-md shadow-blue-500/10">
                <Users size={22} />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-950">Equipe & Projetos</h1>
                <p className="text-xs text-gray-500">
                  Cadastre seus funcionários, libere o acesso por setor e acompanhe os projetos de cada entrega.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={abrirModalNovoFuncionario}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all shadow-md shadow-blue-500/10 active:scale-95 cursor-pointer"
            >
              <Plus size={18} />
              <span>Novo Funcionário</span>
            </button>
          </div>

          {erro && (
            <div className="flex items-center justify-between gap-2 p-3.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl">
              <div className="flex items-center gap-2">
                <AlertTriangle size={18} />
                <span>{erro}</span>
              </div>
              <button
                type="button"
                onClick={() => setErro('')}
                className="text-red-500 hover:text-red-700 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {avisoSucesso && (
            <div className="flex items-center justify-between gap-2 p-3.5 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={18} />
                <span>{avisoSucesso}</span>
              </div>
              <button
                type="button"
                onClick={() => setAvisoSucesso('')}
                className="text-emerald-600 hover:text-emerald-800 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* Cards de Métricas Lado a Lado */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: '16px',
            }}
          >
            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-2xs flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                <Users size={20} />
              </div>
              <div className="min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">
                  Equipe
                </span>
                <p className="text-2xl font-extrabold text-gray-950 leading-tight">
                  {metricas.totalFuncionarios}
                </p>
                <span className="text-[11px] text-emerald-600 font-medium">
                  {metricas.ativos} ativo(s)
                </span>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-2xs flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <TrendingUp size={20} />
              </div>
              <div className="min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">
                  Em Andamento
                </span>
                <p className="text-2xl font-extrabold text-gray-950 leading-tight">
                  {metricas.emAndamento}
                </p>
                <span className="text-[11px] text-gray-500">
                  de {metricas.totalProjetos} projeto(s)
                </span>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-2xs flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 size={20} />
              </div>
              <div className="min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">
                  Concluídos
                </span>
                <p className="text-2xl font-extrabold text-gray-950 leading-tight">
                  {metricas.concluidos}
                </p>
                <span className="text-[11px] text-gray-500">Entregas finalizadas</span>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-2xs flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <FolderKanban size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">
                  Progresso Médio
                </span>
                <div className="flex items-center gap-2.5">
                  <p className="text-2xl font-extrabold text-gray-950 leading-tight">
                    {metricas.mediaProgresso}%
                  </p>
                  <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-full transition-all"
                      style={{ width: `${metricas.mediaProgresso}%` }}
                    />
                  </div>
                </div>
                <span className="text-[11px] text-gray-500">Média geral da equipe</span>
              </div>
            </div>
          </div>

          {/* Barra de Filtros e Busca Alinhada */}
          <div className="bg-white border border-gray-200 rounded-2xl p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'todos', label: 'Todos' },
                  { id: 'ativo', label: 'Ativos' },
                  { id: 'ferias', label: 'Férias' },
                  { id: 'inativo', label: 'Inativos' },
                ] as const
              ).map((aba) => (
                <button
                  key={aba.id}
                  type="button"
                  onClick={() => setFiltroStatus(aba.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    filtroStatus === aba.id
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {aba.label}
                </button>
              ))}
            </div>

            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
              />
              <input
                type="text"
                placeholder="Buscar funcionário, cargo ou projeto..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                style={{ paddingLeft: '36px' }}
                className="w-full pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 outline-none focus:bg-white focus:border-blue-500"
              />
            </div>
          </div>

          {/* Grid de Cards dos Funcionários e Seus Projetos */}
          {carregando ? (
            <div className="flex items-center justify-center py-20 text-gray-500 gap-2 text-sm">
              <Loader2 size={20} className="animate-spin text-blue-600" />
              <span>Carregando equipe e projetos...</span>
            </div>
          ) : funcionariosFiltrados.length === 0 ? (
            <div className="bg-white border border-dashed border-gray-300 rounded-2xl p-12 text-center space-y-2">
              <p className="text-sm font-semibold text-gray-700">
                Nenhum funcionário encontrado
              </p>
              <p className="text-xs text-gray-500">
                Clique em <strong>Novo Funcionário</strong> para cadastrar alguém da sua equipe, liberar o acesso e vincular projetos.
              </p>
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))',
                gap: '20px',
              }}
            >
              {funcionariosFiltrados.map((func) => {
                const projetos = func.projetos || [];
                const mediaFunc =
                  projetos.length > 0
                    ? Math.round(
                        projetos.reduce((acc, p) => acc + (Number(p.progresso) || 0), 0) /
                          projetos.length
                      )
                    : 0;

                return (
                  <div
                    key={func._id}
                    className="bg-white border border-gray-200 rounded-2xl p-5 shadow-2xs flex flex-col justify-between gap-4"
                  >
                    {/* Topo do Card: Dados do Funcionário */}
                    <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-4">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 text-blue-700 font-extrabold text-base flex items-center justify-center shrink-0">
                          {func.nome.charAt(0).toUpperCase()}
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h2 className="text-base font-bold text-gray-950 truncate">
                              {func.nome}
                            </h2>
                            {badgeStatusFunc(func.status)}
                            {badgePerfilAcesso(func.perfilAcesso)}
                          </div>

                          <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 mt-0.5">
                            <Briefcase size={13} />
                            <span>{func.cargo}</span>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-500 mt-1.5">
                            {func.email && (
                              <span className="inline-flex items-center gap-1">
                                <Mail size={11} className="text-gray-400" />
                                {func.email}
                              </span>
                            )}
                            {func.telefone && (
                              <span className="inline-flex items-center gap-1">
                                <Phone size={11} className="text-gray-400" />
                                {formatarTelefone(func.telefone)}
                              </span>
                            )}
                            {func.dataAdmissao && (
                              <span className="inline-flex items-center gap-1">
                                <Calendar size={11} className="text-gray-400" />
                                Desde {formatarDataBR(func.dataAdmissao)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => abrirModalEditarFuncionario(func)}
                          title="Editar funcionário e permissões"
                          className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExcluirFuncionario(func._id)}
                          title="Excluir funcionário"
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>

                    {/* Seção de Projetos Desenvolvidos por Este Funcionário */}
                    <div className="space-y-3 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-gray-800">
                          <FolderKanban size={15} className="text-blue-600" />
                          <span>Projetos ({projetos.length})</span>
                          {projetos.length > 0 && (
                            <span className="text-[11px] font-semibold text-gray-500">
                              • Média: {mediaFunc}%
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => abrirModalNovoProjeto(func)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition-colors cursor-pointer"
                        >
                          <Plus size={13} />
                          <span>Vincular Projeto</span>
                        </button>
                      </div>

                      {projetos.length === 0 ? (
                        <div className="border border-dashed border-gray-200 rounded-xl p-4 text-center text-xs text-gray-400">
                          Nenhum projeto vinculado ainda. Clique em{' '}
                          <strong>Vincular Projeto</strong> acima.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {projetos.map((proj) => (
                            <div
                              key={proj._id}
                              className="bg-gray-50/90 border border-gray-200/90 rounded-xl p-3 space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-xs font-bold text-gray-900">
                                      {proj.nome}
                                    </span>
                                    {badgeStatusProjeto(proj.status)}
                                  </div>
                                  {(proj.cliente || proj.prazo) && (
                                    <div className="text-[11px] text-gray-500 mt-0.5 flex flex-wrap items-center gap-2">
                                      {proj.cliente && <span>Cliente: {proj.cliente}</span>}
                                      {proj.prazo && (
                                        <span>• Entrega: {formatarDataBR(proj.prazo)}</span>
                                      )}
                                    </div>
                                  )}
                                  {proj.descricao && (
                                    <p className="text-[11px] text-gray-500 mt-1 line-clamp-1">
                                      {proj.descricao}
                                    </p>
                                  )}
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => abrirModalEditarProjeto(func, proj)}
                                    title="Editar projeto"
                                    className="p-1 text-gray-400 hover:text-blue-600 hover:bg-white rounded-md cursor-pointer"
                                  >
                                    <Pencil size={12} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleExcluirProjeto(func, proj._id)}
                                    title="Remover projeto"
                                    className="p-1 text-gray-400 hover:text-red-600 hover:bg-white rounded-md cursor-pointer"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </div>

                              {/* Barra de Progresso Interativa */}
                              <div className="space-y-1">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="font-medium text-gray-500">Progresso</span>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleAtualizarProgressoRapido(
                                          func,
                                          proj._id,
                                          proj.progresso - 10
                                        )
                                      }
                                      className="px-1.5 py-0.5 rounded bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 font-bold cursor-pointer"
                                      title="Diminuir 10%"
                                    >
                                      -10%
                                    </button>
                                    <span className="font-bold text-gray-900 min-w-[34px] text-center">
                                      {proj.progresso}%
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleAtualizarProgressoRapido(
                                          func,
                                          proj._id,
                                          proj.progresso + 10
                                        )
                                      }
                                      className="px-1.5 py-0.5 rounded bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 font-bold cursor-pointer"
                                      title="Avançar 10%"
                                    >
                                      +10%
                                    </button>
                                  </div>
                                </div>

                                <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all duration-300 ${
                                      proj.progresso === 100
                                        ? 'bg-emerald-600'
                                        : proj.status === 'pausado'
                                          ? 'bg-amber-500'
                                          : 'bg-blue-600'
                                    }`}
                                    style={{ width: `${proj.progresso}%` }}
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* MODAL: CADASTRAR / EDITAR FUNCIONÁRIO + ACESSO AO SISTEMA */}
      {modalFuncAberto && (
        <div
          onClick={() => setModalFuncAberto(false)}
          style={{ padding: '12px' }}
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center z-50"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '740px',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
            }}
            className="bg-white rounded-2xl border border-gray-200 shadow-2xl overflow-hidden"
          >
            {/* Cabeçalho fixo do modal */}
            <div
              style={{ padding: '12px 20px', flexShrink: 0 }}
              className="flex items-center justify-between border-b border-gray-100 bg-gray-50"
            >
              <h2 className="text-sm font-bold text-gray-950 flex items-center gap-2">
                <Users size={16} className="text-blue-600" />
                {editandoFuncId ? 'Editar Funcionário & Acesso' : 'Cadastrar Funcionário & Acesso'}
              </h2>
              <button
                type="button"
                onClick={() => setModalFuncAberto(false)}
                className="p-1 hover:bg-gray-200 rounded-lg text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Formulário com corpo rolável e rodapé sempre visível */}
            <form
              onSubmit={handleSalvarFuncionario}
              style={{
                display: 'flex',
                flexDirection: 'column',
                flex: 1,
                minHeight: 0,
                overflow: 'hidden',
              }}
              className="text-xs"
            >
              <div
                style={{
                  padding: '16px 20px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  flex: 1,
                  overflowY: 'auto',
                }}
              >
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: '12px',
                  }}
                >
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      Nome Completo *
                    </label>
                    <input
                      type="text"
                      required
                      autoFocus
                      placeholder="Ex: Lucas Almeida"
                      value={nome}
                      onChange={(e) => setNome(e.target.value)}
                      style={{ padding: '8px 12px' }}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      Cargo / Função *
                    </label>
                    <input
                      type="text"
                      required
                      list="cargos-sugeridos"
                      placeholder="Ex: Desenvolvedor Full-Stack"
                      value={cargo}
                      onChange={(e) => setCargo(e.target.value)}
                      style={{ padding: '8px 12px' }}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                    <datalist id="cargos-sugeridos">
                      {CARGOS_SUGERIDOS.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Status</label>
                    <select
                      value={statusFunc}
                      onChange={(e) => setStatusFunc(e.target.value as StatusFuncionario)}
                      style={{ padding: '8px 12px' }}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 outline-none cursor-pointer"
                    >
                      <option value="ativo">Ativo</option>
                      <option value="ferias">Férias</option>
                      <option value="inativo">Inativo</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">WhatsApp</label>
                    <input
                      type="text"
                      placeholder="(11) 99999-9999"
                      value={telefone}
                      onChange={(e) => setTelefone(e.target.value)}
                      style={{ padding: '8px 12px' }}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">
                      Data de Entrada
                    </label>
                    <input
                      type="date"
                      value={dataAdmissao}
                      onChange={(e) => setDataAdmissao(e.target.value)}
                      style={{ padding: '8px 12px' }}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Observações</label>
                    <input
                      type="text"
                      placeholder="Especialidades, horários ou notas..."
                      value={observacoes}
                      onChange={(e) => setObservacoes(e.target.value)}
                      style={{ padding: '8px 12px' }}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>
                </div>

                {/* BLOCO DE ACESSO AO SISTEMA POR SETOR */}
                <div
                  style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}
                  className="bg-slate-50 border border-slate-200 rounded-2xl"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <KeyRound size={14} className="text-blue-600 shrink-0" />
                      <span className="font-bold text-gray-900 text-xs">
                        Acesso ao Sistema (Login & Telas)
                      </span>
                    </div>

                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={criarAcessoSistema}
                        onChange={(e) => setCriarAcessoSistema(e.target.checked)}
                        className="rounded accent-blue-600 cursor-pointer"
                      />
                      <span className="font-semibold text-gray-700">Liberar login</span>
                    </label>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: '12px',
                    }}
                  >
                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">
                        E-mail de Login {criarAcessoSistema ? '*' : ''}
                      </label>
                      <div className="relative flex items-center">
                        <Mail
                          size={13}
                          style={{ left: '11px' }}
                          className="absolute text-gray-400 pointer-events-none"
                        />
                        <input
                          type="email"
                          required={criarAcessoSistema}
                          placeholder="dev@empresa.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          style={{ padding: '8px 12px 8px 34px' }}
                          className="w-full bg-white border border-gray-200 rounded-xl text-xs text-gray-900 focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-gray-700 mb-1">
                        {editandoFuncId ? 'Nova Senha (Opcional)' : 'Senha Inicial *'}
                      </label>
                      <div className="relative flex items-center">
                        <Lock
                          size={13}
                          style={{ left: '11px' }}
                          className="absolute text-gray-400 pointer-events-none"
                        />
                        <input
                          type="password"
                          required={criarAcessoSistema && !editandoFuncId}
                          disabled={!criarAcessoSistema}
                          placeholder={editandoFuncId ? 'Manter atual' : '••••••••'}
                          value={senhaAcesso}
                          onChange={(e) => setSenhaAcesso(e.target.value)}
                          style={{ padding: '8px 12px 8px 34px' }}
                          className="w-full bg-white border border-gray-200 rounded-xl text-xs text-gray-900 focus:ring-2 focus:ring-blue-500 outline-none disabled:opacity-50"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Seleção Rápida de Setor / Perfil */}
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1.5">
                      Setor / Perfil de Acesso
                    </label>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                        gap: '10px',
                      }}
                    >
                      {(
                        [
                          {
                            id: 'desenvolvedor',
                            titulo: 'Desenvolvedor',
                            desc: '4 telas essenciais',
                          },
                          {
                            id: 'gerente',
                            titulo: 'Gerente',
                            desc: 'Gestão operacional',
                          },
                          {
                            id: 'admin',
                            titulo: 'Administrador',
                            desc: 'Acesso total',
                          },
                        ] as const
                      ).map((item) => {
                        const selecionado = perfilAcesso === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleAlterarPerfilAcesso(item.id)}
                            style={{ padding: '8px 10px' }}
                            className={`rounded-xl border text-left transition-all cursor-pointer ${
                              selecionado
                                ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                                : 'bg-white text-gray-800 border-gray-200 hover:border-blue-300'
                            }`}
                          >
                            <div className="font-bold text-xs">{item.titulo}</div>
                            <div
                              className={`text-[10px] ${
                                selecionado ? 'text-blue-100' : 'text-gray-400'
                              }`}
                            >
                              {item.desc}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Telas Liberadas para Este Funcionário */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-semibold text-gray-700">
                        Telas visíveis no menu ({permissoesSelecionadas.length})
                      </span>
                      <span className="text-[10px] text-gray-500">
                        Clique para ajustar
                      </span>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '6px',
                      }}
                    >
                      {TELAS_SISTEMA.map((tela) => {
                        const ativa = permissoesSelecionadas.includes(tela.rota);
                        return (
                          <button
                            key={tela.rota}
                            type="button"
                            onClick={() => togglePermissaoRota(tela.rota)}
                            style={{ padding: '4px 10px' }}
                            className={`rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                              ativa
                                ? 'bg-blue-50 text-blue-700 border-blue-300'
                                : 'bg-white text-gray-400 border-gray-200 hover:text-gray-600'
                            }`}
                          >
                            {tela.nome}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Rodapé fixo sempre visível e clicável */}
              <div
                style={{
                  padding: '12px 20px',
                  gap: '10px',
                  flexShrink: 0,
                }}
                className="flex justify-end items-center border-t border-gray-200 bg-gray-50"
              >
                <button
                  type="button"
                  onClick={() => setModalFuncAberto(false)}
                  style={{ padding: '8px 16px' }}
                  className="font-semibold text-gray-700 hover:bg-gray-200/70 rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvando || !nome.trim()}
                  style={{ padding: '8px 18px' }}
                  className="inline-flex items-center gap-2 font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  {salvando && <Loader2 size={14} className="animate-spin" />}
                  <span>{editandoFuncId ? 'Salvar Alterações' : 'Cadastrar Funcionário'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: VINCULAR / EDITAR PROJETO DO FUNCIONÁRIO */}
      {modalProjAberto && funcAlvoProjeto && (
        <div
          onClick={() => setModalProjAberto(false)}
          style={{ padding: '16px' }}
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center z-50"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ width: '100%', maxWidth: '540px', maxHeight: '90vh' }}
            className="bg-white rounded-2xl border border-gray-200 shadow-2xl overflow-hidden"
          >
            <div
              style={{ padding: '14px 20px' }}
              className="flex items-center justify-between border-b border-gray-100 bg-gray-50"
            >
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-gray-950 flex items-center gap-2">
                  <FolderKanban size={16} className="text-blue-600" />
                  {editandoProjId ? 'Atualizar Projeto' : 'Vincular Projeto'}
                </h2>
                <p className="text-[11px] text-gray-500 truncate mt-0.5">
                  Responsável: <strong>{funcAlvoProjeto.nome}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalProjAberto(false)}
                className="p-1 hover:bg-gray-200 rounded-lg text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form
              onSubmit={handleSalvarProjeto}
              style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}
              className="text-xs"
            >
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Nome do Projeto *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Ex: Emissor Fiscal NF-e / Site Institucional"
                  value={projNome}
                  onChange={(e) => setProjNome(e.target.value)}
                  style={{ padding: '8px 12px' }}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: '12px',
                }}
              >
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Cliente (Opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: GTS / Cliente X"
                    value={projCliente}
                    onChange={(e) => setProjCliente(e.target.value)}
                    style={{ padding: '8px 12px' }}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Prazo de Entrega
                  </label>
                  <input
                    type="date"
                    value={projPrazo}
                    onChange={(e) => setProjPrazo(e.target.value)}
                    style={{ padding: '8px 12px' }}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 outline-none"
                  />
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: '12px',
                }}
              >
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Status do Projeto
                  </label>
                  <select
                    value={projStatus}
                    onChange={(e) => setProjStatus(e.target.value as StatusProjeto)}
                    style={{ padding: '8px 12px' }}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 outline-none cursor-pointer"
                  >
                    <option value="em_andamento">Em Andamento</option>
                    <option value="aguardando">Aguardando</option>
                    <option value="pausado">Pausado</option>
                    <option value="concluido">Concluído</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Progresso Atual: <strong>{projProgresso}%</strong>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={projProgresso}
                    onChange={(e) => setProjProgresso(Number(e.target.value))}
                    className="w-full mt-2 accent-blue-600 cursor-pointer"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Etapa Atual / Detalhes
                </label>
                <textarea
                  rows={2}
                  placeholder="O que está sendo desenvolvido agora..."
                  value={projDescricao}
                  onChange={(e) => setProjDescricao(e.target.value)}
                  style={{ padding: '8px 12px' }}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                />
              </div>

              <div
                style={{ paddingTop: '12px', gap: '10px' }}
                className="flex justify-end border-t border-gray-100"
              >
                <button
                  type="button"
                  onClick={() => setModalProjAberto(false)}
                  style={{ padding: '8px 16px' }}
                  className="font-semibold text-gray-700 hover:bg-gray-100 rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvando || !projNome.trim()}
                  style={{ padding: '8px 18px' }}
                  className="inline-flex items-center gap-2 font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  {salvando && <Loader2 size={14} className="animate-spin" />}
                  <span>Salvar Projeto</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Navbar>
  );
}