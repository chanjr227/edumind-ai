import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import { ChevronLeft, ChevronRight, Pencil, Plus, Search, Trash2, UserRound } from "lucide-react";

import { useAuth } from "../hooks/useAuth";
import userManagementService, {
  type ManagedUser,
  type ManagedUserRole,
} from "../services/userManagementService";
import "../styles/AccountManagement.css";

type AccountRole = Exclude<ManagedUserRole, "SUPER_ADMIN">;

const getErrorMessage = (error: unknown, fallback: string) => {
  if (isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message || fallback;
  }
  return error instanceof Error ? error.message : fallback;
};

function AccountManagement() {
  const { user } = useAuth();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalUsers, setTotalUsers] = useState(0);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyUserId, setBusyUserId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<AccountRole>("STUDENT");
  const listRequestId = useRef(0);

  const loadUsers = useCallback(async (targetPage: number, query: string) => {
    const requestId = ++listRequestId.current;
    setLoading(true);
    setError("");
    try {
      const result = await userManagementService.list(targetPage, query);
      if (requestId !== listRequestId.current) return;
      setUsers(result.users);
      setTotalPages(Math.max(1, result.pagination.totalPages));
      setTotalUsers(result.pagination.total);
    } catch (loadError) {
      if (requestId === listRequestId.current) {
        setError(getErrorMessage(loadError, "Gagal memuat daftar akun."));
      }
    } finally {
      if (requestId === listRequestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadUsers(page, search), 0);
    return () => window.clearTimeout(timer);
  }, [loadUsers, page, search]);

  const resetForm = () => {
    setFormOpen(false);
    setEditingUser(null);
    setName("");
    setEmail("");
    setPassword("");
    setRole("STUDENT");
  };

  const openCreateForm = () => {
    resetForm();
    setFormOpen(true);
    setError("");
    setNotice("");
  };

  const openEditForm = (account: ManagedUser) => {
    if (account.role === "SUPER_ADMIN") return;
    setEditingUser(account);
    setName(account.name);
    setEmail(account.email);
    setPassword("");
    setRole(account.role);
    setFormOpen(true);
    setError("");
    setNotice("");
  };

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);

    try {
      if (editingUser) {
        const profileChanged =
          name.trim() !== editingUser.name ||
          email.trim().toLowerCase() !== editingUser.email ||
          password.length > 0;
        if (profileChanged) {
          await userManagementService.update(editingUser.id, {
            name: name.trim(),
            email: email.trim(),
            ...(password ? { password } : {}),
          });
        }
        if (role !== editingUser.role) {
          await userManagementService.updateRole(editingUser.id, role);
        }
        setNotice("Perubahan akun berhasil disimpan.");
        await loadUsers(page, search);
      } else {
        await userManagementService.create({
          name: name.trim(),
          email: email.trim(),
          password,
          role,
        });
        setNotice("Akun baru berhasil dibuat.");
        setPage(1);
        await loadUsers(1, search);
      }
      resetForm();
    } catch (saveError) {
      if (editingUser) await loadUsers(page, search);
      setError(getErrorMessage(saveError, "Gagal menyimpan perubahan akun."));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusToggle = async (account: ManagedUser) => {
    setError("");
    setNotice("");
    setBusyUserId(account.id);
    try {
      await userManagementService.updateStatus(account.id, !account.isActive);
      setNotice(`Akun ${account.isActive ? "dinonaktifkan" : "diaktifkan"}.`);
      await loadUsers(page, search);
    } catch (statusError) {
      setError(getErrorMessage(statusError, "Gagal mengubah status akun."));
    } finally {
      setBusyUserId(null);
    }
  };

  const handleDelete = async (account: ManagedUser) => {
    if (
      !window.confirm(
        `Hapus akun ${account.name} (${account.email}) secara permanen? Akun yang masih memiliki data terkait tidak dapat dihapus.`,
      )
    ) {
      return;
    }

    setError("");
    setNotice("");
    setBusyUserId(account.id);
    const targetPage = users.length === 1 && page > 1 ? page - 1 : page;
    try {
      await userManagementService.remove(account.id);
      setNotice("Akun berhasil dihapus.");
      if (targetPage !== page) setPage(targetPage);
      await loadUsers(targetPage, search);
    } catch (deleteError) {
      setError(
        getErrorMessage(
          deleteError,
          "Akun tidak dapat dihapus karena masih memiliki data terkait.",
        ),
      );
    } finally {
      setBusyUserId(null);
    }
  };

  return (
    <div className="account-management-page">
      <header className="account-management-header">
        <div>
          <span className="account-management-eyebrow">ADMINISTRASI</span>
          <h1>Manajemen Akun</h1>
          <p>Buat akun, perbarui informasi, dan kelola akses pengguna.</p>
        </div>
        <button type="button" className="account-primary-button" onClick={openCreateForm}>
          <Plus size={17} />
          Buat akun
        </button>
      </header>

      {error && <div className="account-alert account-alert-error" role="alert">{error}</div>}
      {notice && <div className="account-alert account-alert-success" role="status">{notice}</div>}

      {formOpen && (
        <section className="account-form-panel">
          <div className="account-panel-heading">
            <div>
              <h2>{editingUser ? "Edit akun" : "Buat akun baru"}</h2>
              <p>
                {editingUser
                  ? "Kosongkan password jika tidak ingin menggantinya."
                  : "Akun baru dapat langsung digunakan untuk masuk."}
              </p>
            </div>
            <button type="button" className="account-text-button" onClick={resetForm}>
              Batal
            </button>
          </div>
          <form className="account-form" onSubmit={handleSubmit}>
            <label>
              Nama
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                minLength={2}
                maxLength={150}
                autoComplete="name"
                required
              />
            </label>
            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                maxLength={191}
                autoComplete="email"
                required
              />
            </label>
            <label>
              {editingUser ? "Password baru (opsional)" : "Password"}
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={8}
                autoComplete="new-password"
                required={!editingUser}
                placeholder={editingUser ? "Minimal 8 karakter" : ""}
              />
            </label>
            <label>
              Peran
              <select
                value={role}
                onChange={(event) => setRole(event.target.value as AccountRole)}
              >
                <option value="STUDENT">Murid</option>
                <option value="TEACHER">Guru</option>
                <option value="ADMIN">Admin</option>
              </select>
            </label>
            <div className="account-form-actions">
              <button type="submit" className="account-primary-button" disabled={saving}>
                {saving ? "Menyimpan..." : editingUser ? "Simpan perubahan" : "Buat akun"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="account-list-panel">
        <div className="account-list-toolbar">
          <div>
            <h2>Daftar akun</h2>
            <p>{totalUsers} akun terdaftar</p>
          </div>
          <form className="account-search" onSubmit={handleSearch}>
            <Search size={17} />
            <input
              type="search"
              placeholder="Cari nama atau email"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              aria-label="Cari nama atau email"
            />
            <button type="submit">Cari</button>
          </form>
        </div>

        {loading ? (
          <div className="account-empty-state">Memuat daftar akun...</div>
        ) : users.length === 0 ? (
          <div className="account-empty-state">Tidak ada akun yang cocok.</div>
        ) : (
          <div className="account-table-wrap">
            <table className="account-table">
              <thead>
                <tr>
                  <th>Pengguna</th>
                  <th>Peran</th>
                  <th>Status</th>
                  <th>Bergabung</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {users.map((account) => {
                  const protectedAccount = account.role === "SUPER_ADMIN";
                  const isSelf = account.id === user?.id;
                  const busy = busyUserId === account.id;
                  return (
                    <tr key={account.id}>
                      <td>
                        <div className="account-user-cell">
                          <span className="account-user-avatar">
                            <UserRound size={17} />
                          </span>
                          <span>
                            <strong>{account.name}</strong>
                            <small>{account.email}</small>
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className={`account-role-badge role-${account.role.toLowerCase()}`}>
                          {account.role.replaceAll("_", " ")}
                        </span>
                      </td>
                      <td>
                        <span className={`account-status ${account.isActive ? "active" : "inactive"}`}>
                          {account.isActive ? "Aktif" : "Nonaktif"}
                        </span>
                      </td>
                      <td>{new Date(account.createdAt).toLocaleDateString("id-ID")}</td>
                      <td>
                        {protectedAccount ? (
                          <span className="account-protected-label">Dilindungi</span>
                        ) : (
                          <div className="account-row-actions">
                            <button
                              type="button"
                              className="account-icon-button"
                              onClick={() => openEditForm(account)}
                              title="Edit akun"
                              aria-label={`Edit akun ${account.name}`}
                              disabled={busy}
                            >
                              <Pencil size={16} />
                            </button>
                            <button
                              type="button"
                              className="account-action-button"
                              onClick={() => void handleStatusToggle(account)}
                              disabled={busy || isSelf}
                            >
                              {busy ? "Memproses..." : account.isActive ? "Nonaktifkan" : "Aktifkan"}
                            </button>
                            <button
                              type="button"
                              className="account-icon-button danger"
                              onClick={() => void handleDelete(account)}
                              title="Hapus akun"
                              aria-label={`Hapus akun ${account.name}`}
                              disabled={busy || isSelf}
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="account-pagination">
          <span>Halaman {page} dari {totalPages}</span>
          <div>
            <button
              type="button"
              className="account-icon-button"
              aria-label="Halaman sebelumnya"
              disabled={page <= 1 || loading}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              <ChevronLeft size={17} />
            </button>
            <button
              type="button"
              className="account-icon-button"
              aria-label="Halaman berikutnya"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export default AccountManagement;
