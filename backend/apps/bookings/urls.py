from django.urls import path
from rest_framework.routers import SimpleRouter

from apps.bookings import availability_apis
from apps.bookings.activation_apis import AdminListingActivateApi, AdminListingDeactivateApi
from apps.bookings.apis import (
    BookingDetailApi,
    BookingListApi,
    CatalogListingListApi,
    CategoryCreateApi,
    CategoryDeleteApi,
    CategoryDetailApi,
    CategoryListApi,
    CategoryUpdateApi,
    ListingApproveApi,
    ListingHideApi,
    ListingListApi,
    ListingRejectApi,
    ProviderListingListApi,
    ReferenceCreateApi,
    ReferenceDeleteApi,
    ReferenceListApi,
    ReferenceUpdateApi,
)
from apps.bookings.calendar_api import ManagerCalendarApi
from apps.bookings.manager_apis import (
    ManagerCategoryListApi,
    ManagerResourceCreateApi,
    ManagerResourceDeleteApi,
    ManagerResourceDetailApi,
    ManagerResourceListApi,
    ManagerResourceUpdateApi,
    ProviderBookingCancelApi,
    ProviderBookingDetailApi,
    ProviderBookingListApi,
    ProviderListingDetailApi,
)
from apps.bookings.views import BookingViewSet
from apps.common.apis import api_methods

router = SimpleRouter()
router.register("bookings", BookingViewSet, basename="booking")

urlpatterns = [
    path("manager/categories/", ManagerCategoryListApi.as_view(), name="manager-category-list"),
    path("manager/calendar/", ManagerCalendarApi.as_view(), name="manager-calendar"),
    path(
        "admin/references/",
        api_methods(methods={"GET": ReferenceListApi, "POST": ReferenceCreateApi}),
        name="admin-reference-list",
    ),
    path(
        "admin/references/<str:reference_id>/",
        api_methods(methods={"PATCH": ReferenceUpdateApi, "DELETE": ReferenceDeleteApi}),
        name="admin-reference-detail",
    ),
    path("admin/bookings/", BookingListApi.as_view(), name="admin-booking-list"),
    path(
        "admin/bookings/<str:booking_id>/",
        BookingDetailApi.as_view(),
        name="admin-booking-detail",
    ),
    path("admin/listings/", ListingListApi.as_view(), name="admin-listing-list"),
    path(
        "admin/listings/<str:resource_id>/approve/",
        ListingApproveApi.as_view(),
        name="admin-listing-approve",
    ),
    path(
        "admin/listings/<str:resource_id>/reject/",
        ListingRejectApi.as_view(),
        name="admin-listing-reject",
    ),
    path(
        "admin/listings/<str:resource_id>/hide/",
        ListingHideApi.as_view(),
        name="admin-listing-hide",
    ),
    path(
        "admin/listings/<str:resource_id>/activate/",
        AdminListingActivateApi.as_view(),
        name="admin-listing-activate",
    ),
    path(
        "admin/listings/<str:resource_id>/deactivate/",
        AdminListingDeactivateApi.as_view(),
        name="admin-listing-deactivate",
    ),
    path(
        "admin/categories/",
        api_methods(methods={"GET": CategoryListApi, "POST": CategoryCreateApi}),
        name="admin-category-list",
    ),
    path(
        "admin/categories/<str:category_id>/",
        api_methods(
            methods={
                "GET": CategoryDetailApi,
                "PATCH": CategoryUpdateApi,
                "DELETE": CategoryDeleteApi,
            }
        ),
        name="admin-category-detail",
    ),
    path(
        "manager/resources/<str:resource_id>/schedule/",
        availability_apis.ScheduleApi.as_view(),
        name="manager-resource-schedule",
    ),
    path(
        "manager/resources/<str:resource_id>/blocks/",
        availability_apis.ResourceBlocksApi.as_view(),
        name="manager-resource-block-create",
    ),
    path(
        "manager/resources/<str:resource_id>/blocks/<str:block_id>/",
        availability_apis.BlockDeleteApi.as_view(),
        name="manager-resource-block-delete",
    ),
    *router.urls,
    path("listings/", CatalogListingListApi.as_view(), name="catalog-listing-list"),
    path("provider/listings/", ProviderListingListApi.as_view(), name="provider-listing-list"),
    path(
        "provider/listings/<str:resource_id>/",
        ProviderListingDetailApi.as_view(),
        name="provider-listing-detail",
    ),
    path(
        "provider/bookings/<str:booking_id>/cancel/",
        ProviderBookingCancelApi.as_view(),
        name="provider-booking-cancel",
    ),
    path("provider/bookings/", ProviderBookingListApi.as_view(), name="provider-booking-list"),
    path(
        "provider/bookings/<str:booking_id>/",
        ProviderBookingDetailApi.as_view(),
        name="provider-booking-detail",
    ),
    path(
        "manager/resources/",
        api_methods(methods={"GET": ManagerResourceListApi, "POST": ManagerResourceCreateApi}),
        name="manager-resource-list",
    ),
    path(
        "manager/resources/<str:resource_id>/",
        api_methods(
            methods={
                "GET": ManagerResourceDetailApi,
                "PATCH": ManagerResourceUpdateApi,
                "DELETE": ManagerResourceDeleteApi,
            }
        ),
        name="manager-resource-detail",
    ),
]
