from django.urls import path

from apps.accounts.apis import (
    UserBlockApi,
    UserDetailApi,
    UserListApi,
    UserRoleChangeApi,
    UserUnblockApi,
)
from apps.accounts.auth_apis import LoginApi, LogoutApi, RegisterApi
from apps.accounts.session import SessionApi

urlpatterns = [
    path("auth/login/", LoginApi.as_view(), name="auth-login"),
    path("auth/logout/", LogoutApi.as_view(), name="auth-logout"),
    path("auth/register/", RegisterApi.as_view(), name="auth-register"),
    path("auth/session/", SessionApi.as_view(), name="auth-session"),
    path("admin/users/", UserListApi.as_view(), name="admin-user-list"),
    path("admin/users/<str:user_id>/", UserDetailApi.as_view(), name="admin-user-detail"),
    path("admin/users/<str:user_id>/block/", UserBlockApi.as_view(), name="admin-user-block"),
    path("admin/users/<str:user_id>/unblock/", UserUnblockApi.as_view(), name="admin-user-unblock"),
    path("admin/users/<str:user_id>/role/", UserRoleChangeApi.as_view(), name="admin-user-role"),
]
