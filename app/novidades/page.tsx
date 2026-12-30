'use client';

import React, { useCallback, useEffect, useMemo, useState, FormEvent } from 'react';
import Navbar from '../components/navbar';
import {
  Megaphone,
  Plus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  ExternalLink,
  Image as ImageIcon,
  X,
  CheckCircle2,
  AlertTriangle,
  Loader2,
} from 'lucide-react';

export type TipoAviso = 'novidade' | 'promocao' | 'manutencao' | 'geral';

export interface AvisoItem {
  _id: string;
  titulo: string;
  mensagem: string;
  tipo: TipoAviso;
  imagemUrl?: string | null;
  linkUrl?: string | null;
  linkTexto?: string | null;
  ativo: boolean;
  createdAt?: string;
}

const STORAGE_AVISOS_KEY = '@gtsconect:novidades_v1';

const TIPOS: { value: TipoAviso; label: string; badge: string }[] = [
  { value: 'novidade', label: 'Novidade', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  { value: 'promocao', label: 'Publicidade', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { value: 'manutencao', label: 'Aviso / Alerta', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  { value: 'geral', label: 'Geral GTS', badge: 'bg-slate-100 text-slate-700 border-slate-200' },
];

const FORM_INICIAL = {
  titulo: '',
  mensagem: '',
  tipo: 'novidade' as TipoAviso,
  imagemUrl: '',
  linkUrl: '',
  linkTexto: 'Saiba mais',
  ativo: true,
};

function formatarDataBR(iso?: string) {
  if (!iso) return 'Agora';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getTipoMeta(tipo: TipoAviso) {
  return TIPOS.find((t) => t.value === tipo) || TIPOS[3];
}

export default function NovidadesPage() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  const getAuthHeaders = useCallback((isJson = true): HeadersInit => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    const headers: Record<string, string> = {};
    if (isJson) headers['Content-Type'] = 'application/json';
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  }, []);

  const [avisos, setAvisos] = useState<AvisoItem[]>([]);
  const [filtro, setFiltro] = useState<'todos' | TipoAviso>('todos');
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [avisoSucesso, setAvisoSucesso] = useState('');

  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [form, setForm] = useState(FORM_INICIAL);

  const salvarCacheLocal = (lista: AvisoItem[]) => {
    try {
      localStorage.setItem(STORAGE_AVISOS_KEY, JSON.stringify(lista));
    } catch {
      // ignora erro de storage
    }
  };

  const carregarAvisos = useCallback(async () => {
    setCarregando(true);
    try {
      setErro('');
      const cacheRaw = localStorage.getItem(STORAGE_AVISOS_KEY);
      if (cacheRaw) {
        const parsed = JSON.parse(cacheRaw);
        if (Array.isArray(parsed)) setAvisos(parsed);
      }

      const res = await fetch(`${apiUrl}/api/avisos`, {
        headers: getAuthHeaders(false),
        cache: 'no-store',
      });

      if (res.status === 401 || res.status === 403) {
        window.location.href = '/';
        return;
      }

      if (res.ok) {
        const data = await res.json();
        const lista = Array.isArray(data?.avisos) ? data.avisos : Array.isArray(data) ? data : [];
        setAvisos(lista);
        salvarCacheLocal(lista);
      }
    } catch {
      // mantém cache local se a rota ainda não estiver no ar
    } finally {
      setCarregando(false);
    }
  }, [apiUrl, getAuthHeaders]);

  useEffect(() => {
    carregarAvisos();
  }, [carregarAvisos]);

  const filtrados = useMemo(() => {
    if (filtro === 'todos') return avisos;
    return avisos.filter((a) => a.tipo === filtro);
  }, [avisos, filtro]);

  const totalAtivos = useMemo(() => avisos.filter((a) => a.ativo).length, [avisos]);

  const abrirNovo = () => {
    setEditandoId(null);
    setForm(FORM_INICIAL);
    setModalAberto(true);
  };

  const abrirEdicao = (item: AvisoItem) => {
    setEditandoId(item._id);
    setForm({
      titulo: item.titulo || '',
      mensagem: item.mensagem || '',
      tipo: item.tipo || 'novidade',
      imagemUrl: item.imagemUrl || '',
      linkUrl: item.linkUrl || '',
      linkTexto: item.linkTexto || 'Saiba mais',
      ativo: item.ativo !== false,
    });
    setModalAberto(true);
  };

  const handleSalvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.titulo.trim() || !form.mensagem.trim()) return;

    setSalvando(true);
    setErro('');
    setAvisoSucesso('');

    const payload = {
      titulo: form.titulo.trim(),
      mensagem: form.mensagem.trim(),
      tipo: form.tipo,
      imagemUrl: form.imagemUrl.trim() || null,
      linkUrl: form.linkUrl.trim() || null,
      linkTexto: form.linkTexto.trim() || 'Saiba mais',
      ativo: form.ativo,
    };

    try {
      const url = editandoId ? `${apiUrl}/api/avisos/${editandoId}` : `${apiUrl}/api/avisos`;
      const res = await fetch(url, {
        method: editandoId ? 'PUT' : 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        const salvo: AvisoItem = data?.aviso || data;
        setAvisos((prev) => {
          const lista = editandoId
            ? prev.map((a) => (a._id === editandoId ? { ...a, ...payload, ...(salvo?._id ? salvo : {}) } : a))
            : [{ _id: salvo?._id || `local-${Date.now()}`, createdAt: new Date().toISOString(), ...payload }, ...prev];
          salvarCacheLocal(lista);
          return lista;
        });
      } else {
        setAvisos((prev) => {
          const lista = editandoId
            ? prev.map((a) => (a._id === editandoId ? { ...a, ...payload } : a))
            : [{ _id: `local-${Date.now()}`, createdAt: new Date().toISOString(), ...payload }, ...prev];
          salvarCacheLocal(lista);
          return lista;
        });
      }

      setAvisoSucesso(editandoId ? 'Publicação atualizada!' : 'Publicação salva para sincronizar com o app!');
      setModalAberto(false);
    } catch {
      setErro('Não foi possível sincronizar com o servidor.');
    } finally {
      setSalvando(false);
    }
  };

  const handleAlternarAtivo = async (item: AvisoItem) => {
    const proximo = !item.ativo;
    const listaAtualizada = avisos.map((a) => (a._id === item._id ? { ...a, ativo: proximo } : a));
    setAvisos(listaAtualizada);
    salvarCacheLocal(listaAtualizada);

    if (item._id.startsWith('local-')) return;
    try {
      await fetch(`${apiUrl}/api/avisos/${item._id}`, {
        method: 'PUT',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ ...item, ativo: proximo }),
      });
    } catch {
      setErro('Não foi possível atualizar o status no servidor.');
    }
  };

  const handleExcluir = async (id: string) => {
    const listaAtualizada = avisos.filter((a) => a._id !== id);
    setAvisos(listaAtualizada);
    salvarCacheLocal(listaAtualizada);

    if (id.startsWith('local-')) return;
    try {
      await fetch(`${apiUrl}/api/avisos/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(false),
      });
    } catch {
      setErro('Não foi possível sincronizar a exclusão com o servidor.');
    }
  };

  return (
    <Navbar>
      <div className="w-full min-h-screen bg-slate-50 p-6 md:p-8">
        <div className="w-full space-y-6">
          {/* Cabeçalho */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-5">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-md shadow-blue-500/10">
                <Megaphone size={22} />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-950">Novidades & Avisos</h1>
                <p className="text-xs text-gray-500">
                  Publique avisos, campanhas e comunicados gerais para todos os clientes no app.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={abrirNovo}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all shadow-md shadow-blue-500/10 active:scale-95 cursor-pointer"
            >
              <Plus size={18} />
              <span>Nova Publicação</span>
            </button>
          </div>

          {erro && (
            <div className="flex items-center justify-between gap-2 p-3.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl">
              <div className="flex items-center gap-2">
                <AlertTriangle size={18} />
                <span>{erro}</span>
              </div>
              <button type="button" onClick={() => setErro('')} className="text-red-500 hover:text-red-700 cursor-pointer">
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
              <button type="button" onClick={() => setAvisoSucesso('')} className="text-emerald-600 hover:text-emerald-800 cursor-pointer">
                <X size={16} />
              </button>
            </div>
          )}

          {/* Métricas */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: '16px',
            }}
          >
            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-2xs flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                <Megaphone size={20} />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">Total</span>
                <p className="text-2xl font-extrabold text-gray-950 leading-tight">{avisos.length}</p>
                <span className="text-[11px] text-gray-500">Publicações cadastradas</span>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-2xs flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <Eye size={20} />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">No App</span>
                <p className="text-2xl font-extrabold text-gray-950 leading-tight">{totalAtivos}</p>
                <span className="text-[11px] text-emerald-600 font-medium">Ativas para clientes</span>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-2xs flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <EyeOff size={20} />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">Pausadas</span>
                <p className="text-2xl font-extrabold text-gray-950 leading-tight">{avisos.length - totalAtivos}</p>
                <span className="text-[11px] text-gray-500">Ocultas no app</span>
              </div>
            </div>
          </div>

          {/* Filtros */}
          <div className="bg-white border border-gray-200 rounded-2xl p-3.5 shadow-2xs flex items-center gap-1.5 flex-wrap">
            {[{ value: 'todos', label: 'Todos' }, ...TIPOS].map((f) => {
              const ativo = filtro === f.value;
              return (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setFiltro(f.value as 'todos' | TipoAviso)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    ativo ? 'bg-blue-600 text-white shadow-2xs' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          {/* Lista */}
          {carregando && avisos.length === 0 ? (
            <div className="flex items-center justify-center py-20 text-gray-500 gap-2 text-sm">
              <Loader2 size={20} className="animate-spin text-blue-600" />
              <span>Carregando novidades...</span>
            </div>
          ) : filtrados.length === 0 ? (
            <div className="bg-white border border-dashed border-gray-300 rounded-2xl p-12 text-center space-y-2">
              <p className="text-sm font-semibold text-gray-700">Nenhuma publicação encontrada</p>
              <p className="text-xs text-gray-500">
                Clique em <strong>Nova Publicação</strong> para criar o primeiro aviso do app.
              </p>
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
                gap: '20px',
              }}
            >
              {filtrados.map((item) => {
                const meta = getTipoMeta(item.tipo);
                return (
                  <div
                    key={item._id}
                    className={`bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-2xs flex flex-col justify-between ${
                      !item.ativo ? 'opacity-75' : ''
                    }`}
                  >
                    <div>
                      {item.imagemUrl && (
                        <div className="h-40 bg-gray-100 overflow-hidden border-b border-gray-100">
                          <img src={item.imagemUrl} alt={item.titulo} className="w-full h-full object-cover" />
                        </div>
                      )}
                      <div className="p-5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${meta.badge}`}>
                            {meta.label}
                          </span>
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                item.ativo ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'
                              }`}
                            >
                              {item.ativo ? 'No app' : 'Pausado'}
                            </span>
                            <span className="text-[11px] text-gray-400">{formatarDataBR(item.createdAt)}</span>
                          </div>
                        </div>

                        <h2 className="text-base font-bold text-gray-950">{item.titulo}</h2>
                        <p className="text-xs text-gray-600 leading-relaxed">{item.mensagem}</p>

                        {item.linkUrl && (
                          <a
                            href={item.linkUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline pt-1"
                          >
                            <ExternalLink size={13} />
                            {item.linkTexto || 'Abrir link'}
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="px-5 py-3 border-t border-gray-100 bg-gray-50/70 flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleAlternarAtivo(item)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-gray-600 hover:bg-gray-200/70 px-2.5 py-1.5 rounded-lg cursor-pointer"
                      >
                        {item.ativo ? <EyeOff size={13} /> : <Eye size={13} />}
                        {item.ativo ? 'Pausar' : 'Ativar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => abrirEdicao(item)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:bg-blue-50 px-2.5 py-1.5 rounded-lg cursor-pointer"
                      >
                        <Pencil size={13} />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExcluir(item._id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:bg-red-50 px-2.5 py-1.5 rounded-lg cursor-pointer"
                      >
                        <Trash2 size={13} />
                        Excluir
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Modal Criar / Editar */}
      {modalAberto && (
        <div
          onClick={() => setModalAberto(false)}
          style={{ padding: '16px' }}
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center z-50"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ width: '100%', maxWidth: '560px', maxHeight: '90vh' }}
            className="bg-white rounded-2xl border border-gray-200 shadow-2xl overflow-hidden flex flex-col"
          >
            <div style={{ padding: '14px 20px' }} className="flex items-center justify-between border-b border-gray-100 bg-gray-50">
              <h2 className="text-sm font-bold text-gray-950 flex items-center gap-2">
                <Megaphone size={16} className="text-blue-600" />
                {editandoId ? 'Editar Publicação' : 'Nova Publicação'}
              </h2>
              <button
                type="button"
                onClick={() => setModalAberto(false)}
                className="p-1 hover:bg-gray-200 rounded-lg text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form
              onSubmit={handleSalvar}
              style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}
              className="text-xs overflow-y-auto"
            >
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Título *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={form.titulo}
                  onChange={(e) => setForm((p) => ({ ...p, titulo: e.target.value }))}
                  placeholder="Ex: Nova atualização no GTS Conect"
                  style={{ padding: '8px 12px' }}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Tipo</label>
                  <select
                    value={form.tipo}
                    onChange={(e) => setForm((p) => ({ ...p, tipo: e.target.value as TipoAviso }))}
                    style={{ padding: '8px 12px' }}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 outline-none cursor-pointer"
                  >
                    {TIPOS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-end pb-1.5">
                  <label className="inline-flex items-center gap-2 font-semibold text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.ativo}
                      onChange={(e) => setForm((p) => ({ ...p, ativo: e.target.checked }))}
                      className="rounded accent-blue-600 cursor-pointer"
                    />
                    Publicar ativo no app
                  </label>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">Mensagem *</label>
                <textarea
                  required
                  rows={4}
                  value={form.mensagem}
                  onChange={(e) => setForm((p) => ({ ...p, mensagem: e.target.value }))}
                  placeholder="Escreva o aviso que vai aparecer para todos os clientes..."
                  style={{ padding: '8px 12px' }}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-gray-700 mb-1">URL da Imagem / Banner (opcional)</label>
                <div className="relative flex items-center">
                  <ImageIcon size={13} style={{ left: '11px' }} className="absolute text-gray-400 pointer-events-none" />
                  <input
                    type="url"
                    value={form.imagemUrl}
                    onChange={(e) => setForm((p) => ({ ...p, imagemUrl: e.target.value }))}
                    placeholder="https://..."
                    style={{ padding: '8px 12px 8px 34px' }}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Link do Botão (opcional)</label>
                  <input
                    type="url"
                    value={form.linkUrl}
                    onChange={(e) => setForm((p) => ({ ...p, linkUrl: e.target.value }))}
                    placeholder="https://..."
                    style={{ padding: '8px 12px' }}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Texto do Botão</label>
                  <input
                    type="text"
                    value={form.linkTexto}
                    onChange={(e) => setForm((p) => ({ ...p, linkTexto: e.target.value }))}
                    placeholder="Saiba mais"
                    style={{ padding: '8px 12px' }}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-900 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              </div>

              <div style={{ paddingTop: '12px', gap: '10px' }} className="flex justify-end border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setModalAberto(false)}
                  style={{ padding: '8px 16px' }}
                  className="font-semibold text-gray-700 hover:bg-gray-100 rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvando || !form.titulo.trim() || !form.mensagem.trim()}
                  style={{ padding: '8px 18px' }}
                  className="inline-flex items-center gap-2 font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  {salvando && <Loader2 size={14} className="animate-spin" />}
                  <span>{editandoId ? 'Salvar Alterações' : 'Publicar'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Navbar>
  );
}