import api from "./api";

export type ManagedUserRole = "SUPER_ADMIN" | "ADMIN" | "TEACHER" | "STUDENT";

export interface ManagedUser {
  id: number;
  name: string;
  email: string;
  role: ManagedUserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface UserListResult {
  users: ManagedUser[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

interface ApiResponse<T> {
  data: T;
}

const userManagementService = {
  async list(page: number, search: string): Promise<UserListResult> {
    const response = await api.get<ApiResponse<UserListResult>>("/users", {
      params: { page, limit: 10, search: search || undefined },
    });
    return response.data.data;
  },

  async create(user: {
    name: string;
    email: string;
    password: string;
    role: Exclude<ManagedUserRole, "SUPER_ADMIN">;
  }): Promise<void> {
    await api.post("/users", user);
  },

  async update(
    id: number,
    user: { name: string; email: string; password?: string },
  ): Promise<void> {
    await api.put(`/users/${id}`, user);
  },

  async updateRole(
    id: number,
    role: Exclude<ManagedUserRole, "SUPER_ADMIN">,
  ): Promise<void> {
    await api.patch(`/users/${id}/role`, { role });
  },

  async updateStatus(id: number, isActive: boolean): Promise<void> {
    await api.patch(`/users/${id}/status`, { isActive });
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/users/${id}`);
  },
};

export default userManagementService;
