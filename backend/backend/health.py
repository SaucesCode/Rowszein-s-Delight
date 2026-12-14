"""Lightweight unauthenticated health probe for uptime monitors and hosting checks."""
from django.db import DatabaseError, connection
from django.http import JsonResponse
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView


class HealthCheckView(APIView):
    """Returns 200 when the web app and database respond, or 503 when degraded."""
    independent_auth_session = True
    authentication_classes = ()
    permission_classes = [AllowAny]

    def get(self, request):
        try:
            with connection.cursor() as cursor:
                cursor.execute('SELECT 1')
                cursor.fetchone()
        except DatabaseError:
            response = JsonResponse({'status': 'degraded', 'database': 'unavailable'}, status=503)
            response['Cache-Control'] = 'no-store'
            return response
        response = JsonResponse({'status': 'ok', 'database': 'ok'}, status=200)
        response['Cache-Control'] = 'no-store'
        return response
