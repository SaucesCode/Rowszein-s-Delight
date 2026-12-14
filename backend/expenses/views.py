from accounts.permissions import BusinessPermission
from backend.date_filters import filter_by_business_date
from backend.exports import csv_safe, pdf_generated_date
from rest_framework import generics, status
from rest_framework.views import APIView
from rest_framework.response import Response
from django.http import HttpResponse
from decimal import Decimal, localcontext
import csv
import io

from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
from reportlab.lib.styles import getSampleStyleSheet

from .models import Expense
from .serializers import ExpenseSerializer


class ExpenseListCreateView(generics.ListCreateAPIView):
    permission_classes = [BusinessPermission]
    business_actions = {'GET': 'expenses.manage', 'POST': 'expenses.manage', 'OPTIONS': 'expenses.manage'}
    serializer_class = ExpenseSerializer

    def get_queryset(self):
        return filter_by_business_date(Expense.objects.all(), self.request.query_params)

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        return Response({
            'success': True,
            'data': response.data,
            'message': '',
        })

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        if not serializer.is_valid():
            return Response({
                'success': False,
                'error': serializer.errors,
            }, status=status.HTTP_400_BAD_REQUEST)
        serializer.save()
        return Response({
            'success': True,
            'data': serializer.data,
            'message': 'Expense created successfully.',
        }, status=status.HTTP_201_CREATED)


class ExpenseDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [BusinessPermission]
    business_actions = {'GET': 'expenses.manage', 'PUT': 'expenses.manage', 'PATCH': 'expenses.manage', 'DELETE': 'expenses.manage', 'OPTIONS': 'expenses.manage'}
    serializer_class = ExpenseSerializer
    queryset = Expense.objects.all()

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = self.get_serializer(instance)
        return Response({
            'success': True,
            'data': serializer.data,
            'message': '',
        })

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        if not serializer.is_valid():
            return Response({
                'success': False,
                'error': serializer.errors,
            }, status=status.HTTP_400_BAD_REQUEST)
        serializer.save()
        return Response({
            'success': True,
            'data': serializer.data,
            'message': 'Expense updated successfully.',
        })

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.delete()
        return Response({
            'success': True,
            'data': None,
            'message': 'Expense deleted successfully.',
        }, status=status.HTTP_200_OK)


class ExpenseExportCSVView(APIView):
    permission_classes = [BusinessPermission]
    business_actions = {'GET': 'expenses.manage', 'OPTIONS': 'expenses.manage'}

    def get(self, request):
        queryset = filter_by_business_date(Expense.objects.all(), request.query_params)

        response = HttpResponse(content_type='text/csv')
        response['Content-Disposition'] = 'attachment; filename="expenses.csv"'

        writer = csv.writer(response)
        writer.writerow(['ID', 'Date', 'Category', 'Description', 'Amount'])

        for expense in queryset:
            writer.writerow([
                expense.id,
                expense.date,
                csv_safe(expense.get_category_display()),
                csv_safe(expense.description),
                expense.amount,
            ])

        return response


class ExpenseExportPDFView(APIView):
    permission_classes = [BusinessPermission]
    business_actions = {'GET': 'expenses.manage', 'OPTIONS': 'expenses.manage'}

    def get(self, request):
        queryset = filter_by_business_date(Expense.objects.all(), request.query_params)

        buffer = io.BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=A4)
        styles = getSampleStyleSheet()
        elements = []

        elements.append(Paragraph("Expenses Report", styles['Title']))
        elements.append(Paragraph(
            f"Rowszein's Delight — Generated {pdf_generated_date()}",
            styles['Normal']
        ))
        elements.append(Spacer(1, 20))

        table_data = [['ID', 'Date', 'Category', 'Description', 'Amount']]

        total_expenses = Decimal('0.00')
        for expense in queryset:
            table_data.append([
                str(expense.id),
                str(expense.date),
                expense.get_category_display(),
                expense.description or '—',
                f"₱{expense.amount:,.2f}",
            ])
            with localcontext() as context:
                context.prec = 50
                total_expenses += expense.amount

        table_data.append(['', '', '', 'Total Expenses', f"₱{total_expenses:,.2f}"])

        table = Table(table_data, colWidths=[40, 70, 100, 200, 80])
        table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#1e293b')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, 0), 10),
            ('BOTTOMPADDING', (0, 0), (-1, 0), 10),
            ('TOPPADDING', (0, 0), (-1, 0), 10),
            ('BACKGROUND', (0, -1), (-1, -1), colors.HexColor('#f1f5f9')),
            ('FONTNAME', (0, -1), (-1, -1), 'Helvetica-Bold'),
            ('ROWBACKGROUNDS', (0, 1), (-1, -2), [colors.white, colors.HexColor('#f8fafc')]),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#e2e8f0')),
            ('FONTSIZE', (0, 1), (-1, -1), 9),
            ('TOPPADDING', (0, 1), (-1, -1), 8),
            ('BOTTOMPADDING', (0, 1), (-1, -1), 8),
            ('ALIGN', (4, 0), (4, -1), 'RIGHT'),
        ]))

        elements.append(table)
        doc.build(elements)

        buffer.seek(0)
        response = HttpResponse(buffer, content_type='application/pdf')
        response['Content-Disposition'] = 'attachment; filename="expenses.pdf"'
        return response
