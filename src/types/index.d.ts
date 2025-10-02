export interface UserActivityInsert {
    activity_type?: string;
    created_at?: number;
    id?: number;
    ip_address?: string;
    metadata?: string;
    updated_at?: number;
    user_agent?: string;
    user_id: string;
}
export interface UserActivitySelect {
    activity_type?: string;
    created_at?: number;
    id: number;
    ip_address?: string;
    metadata?: string;
    updated_at?: number;
    user_agent?: string;
    user_id: string;
}
export interface UserActivityUpdate {
    activity_type?: string;
    created_at?: number;
    id?: number;
    ip_address?: string;
    metadata?: string;
    updated_at?: number;
    user_agent?: string;
    user_id?: string;
}
