'use client';
import { ReactNode, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  UserCog,
  FolderKanban,
  DollarSign,
  Kanban,
  CalendarDays,
  CreditCard,
  Settings,
  LogOut,
  ShieldCheck,
  Target,
  MessageCircle,
  Mail,
  ListTodo,
  Megaphone,
} from 'lucide-react';

interface LayoutProps {
  children: ReactNode;
}

export type PerfilUsuario = 'admin' | 'gerente' | 'desenvolvedor';

interface UsuarioSessao {
  nome?: string;
  email?: string;
  role?: string;
  perfil?: string;
  setor?: string;
  permissoes?: string[];
}

export const ROTAS_DESENVOLVEDOR = [
  '/dashboard',
  '/projetos',
  '/agendamentos',
  '/tarefas',
];

export const ROTAS_GERENTE = [
  '/dashboard',
  '/clientes',
  '/funcionarios',
  '/projetos',
  '/mensalidades',
  '/pipeline',
  '/agendamentos',
  '/tarefas',
  '/novidades',
];

export function resolverPerfilUsuario(usuario: UsuarioSessao | null): PerfilUsuario {
  if (!usuario) return 'admin';

  const raw = (usuario.role || usuario.perfil || usuario.setor || '')
    .toString()
    .toLowerCase()
    .trim();

  if (
    raw.includes('dev') ||
    raw.includes('desenvolvedor') ||
    raw.includes('programador') ||
    raw.includes('funcionario')
  ) {
    return 'desenvolvedor';
  }

  if (raw.includes('gerente') || raw.includes('manager') || raw.includes('lider')) {
    return 'gerente';
  }

  if (
    raw.includes('admin') ||
    raw.includes('dono') ||
    raw.includes('proprietario') ||
    raw.includes('ceo')
  ) {
    return 'admin';
  }

  return 'admin';
}

export default function SistemaLayout({ children }: LayoutProps) {
  const pathname = usePathname();
  const [perfil, setPerfil] = useState<PerfilUsuario>('admin');
  const [permissoesCustom, setPermissoesCustom] = useState<string[] | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const rawUser = localStorage.getItem('@gtsconect:usuario');
      if (!rawUser) {
        setPerfil('admin');
        return;
      }
      const parsed: UsuarioSessao = JSON.parse(rawUser);
      const perfilDetectado = resolverPerfilUsuario(parsed);
      setPerfil(perfilDetectado);

      if (Array.isArray(parsed.permissoes) && parsed.permissoes.length > 0) {
        setPermissoesCustom(parsed.permissoes);
      } else {
        setPermissoesCustom(null);
      }
    } catch {
      setPerfil('admin');
    }
  }, []);

  const todosMenuItens = [
    { nome: 'Dashboard', rota: '/dashboard', icone: <LayoutDashboard size={18} /> },
    { nome: 'Clientes', rota: '/clientes', icone: <Users size={18} /> },
    { nome: 'Funcionários', rota: '/funcionarios', icone: <UserCog size={18} /> },
    { nome: 'Projetos', rota: '/projetos', icone: <FolderKanban size={18} /> },
    { nome: 'Mensalidades', rota: '/mensalidades', icone: <CreditCard size={18} /> },
    { nome: 'Prospecção', rota: '/prospeccao', icone: <Target size={18} /> },
    { nome: 'Pipeline', rota: '/pipeline', icone: <Kanban size={18} /> },
    { nome: 'WhatsApp', rota: '/whatsapp', icone: <MessageCircle size={18} /> },
    { nome: 'E-mail', rota: '/email', icone: <Mail size={18} /> },
    { nome: 'Agendamentos', rota: '/agendamentos', icone: <CalendarDays size={18} /> },
    { nome: 'Tarefas', rota: '/tarefas', icone: <ListTodo size={18} /> },
    { nome: 'Novidades', rota: '/novidades', icone: <Megaphone size={18} /> },
    { nome: 'Financeiro', rota: '/financeiro', icone: <DollarSign size={18} /> },
    { nome: 'Minha Conta', rota: '/configuracao', icone: <Settings size={18} /> },
  ];

  const rotasPermitidas = (() => {
    if (permissoesCustom && permissoesCustom.length > 0) {
      return permissoesCustom;
    }
    if (perfil === 'desenvolvedor') {
      return ROTAS_DESENVOLVEDOR;
    }
    if (perfil === 'gerente') {
      return ROTAS_GERENTE;
    }
    return todosMenuItens.map((item) => item.rota);
  })();

  const menuItens = todosMenuItens.filter((item) => rotasPermitidas.includes(item.rota));

  // Bloqueia acesso direto via URL caso o usuário não tenha permissão para a rota atual
  useEffect(() => {
    if (!pathname || pathname === '/') return;
    const rotaLiberada = rotasPermitidas.some(
      (r) => pathname === r || pathname.startsWith(`${r}/`)
    );
    if (!rotaLiberada) {
      window.location.href = '/dashboard';
    }
  }, [pathname, rotasPermitidas]);

  const handleLogout = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('token');
      localStorage.removeItem('@gtsconect:usuario');
      window.location.href = '/';
    }
  };

  const labelPerfil =
    perfil === 'desenvolvedor'
      ? 'Acesso Desenvolvedor'
      : perfil === 'gerente'
        ? 'Acesso Gerência'
        : 'Painel Interno de Controle';

  return (
    <div className="flex h-screen bg-gray-50 text-gray-900 overflow-hidden">
      {/* SIDEBAR LATERAL */}
      <aside className="w-64 bg-slate-900 text-white flex flex-col justify-between border-r border-slate-800 shrink-0 h-full">
        <div className="flex flex-col flex-1 min-h-0">
          {/* Topo da Sidebar - Logo */}
          <div className="px-6 py-4 flex items-center gap-2.5 border-b border-slate-800 shrink-0">
            <ShieldCheck size={24} className="text-blue-500 stroke-[2.5]" />
            <span className="font-extrabold tracking-tight text-lg">
              GTS <span className="text-blue-500">CONECT</span>
            </span>
          </div>

          {/* Itens do Menu com respiro nas laterais */}
          <nav className="px-5 py-3 space-y-1 overflow-y-auto flex-1 min-h-0">
            {menuItens.map((item, index) => {
              const isActive = pathname === item.rota || pathname?.startsWith(`${item.rota}/`);
              return (
                <Link
                  key={index}
                  href={item.rota}
                  className={`flex items-center gap-3 px-4 py-2 rounded-xl font-medium text-sm transition-all duration-200 ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/10'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <span className={isActive ? 'text-white' : 'text-slate-400 shrink-0'}>
                    {item.icone}
                  </span>
                  <span className="truncate">{item.nome}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Rodapé da Sidebar */}
        <div className="px-5 py-3.5 border-t border-slate-800 shrink-0 flex items-center justify-center">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl font-medium text-sm text-red-400 bg-red-500/5 hover:bg-red-500/15 hover:text-red-300 transition-all duration-200 cursor-pointer"
          >
            <LogOut size={18} className="shrink-0" />
            <span>Sair do Sistema</span>
          </button>
        </div>
      </aside>

      {/* CONTEÚDO PRINCIPAL */}
      <main className="flex-1 overflow-y-auto bg-slate-50 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-8 sticky top-0 z-10 shrink-0">
          <h1 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">
            {labelPerfil}
          </h1>
          <div className="flex items-center gap-3">
            <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
            <span className="text-xs font-medium text-gray-600 bg-gray-100 px-2.5 py-1 rounded-full">
              Sistema Online
            </span>
          </div>
        </header>

        <div className="flex-1">
          {children}
        </div>
      </main>
    </div>
  );
}