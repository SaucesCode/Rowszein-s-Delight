from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static

from .health import HealthCheckView

urlpatterns = [
    path(settings.ADMIN_URL, admin.site.urls),
    path('api/health/', HealthCheckView.as_view(), name='health-check'),
    path('api/auth/', include('accounts.urls')),
    path('api/ingredients/', include('ingredients.urls')),
    path('api/products/', include('products.urls')),
    path('api/recipes/', include('recipes.urls')),
    path('api/expenses/', include('expenses.urls')),
    path('api/sales/', include('sales.urls')),
    path('api/dashboard/', include('dashboard.urls')),
    path('api/shop/', include('shop.urls')),
    path('api/orders/', include('orders.urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)