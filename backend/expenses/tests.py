from datetime import date
from decimal import Decimal

from django.test import TestCase

from accounts.models import User
from accounts.session_fixtures import SessionClient

from .models import Expense


class ExpenseExportTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(username='expense-owner', role='admin')
        self.client = SessionClient()
        self.client.force_authenticate(self.owner)

    def test_csv_export_neutralizes_formula_prefixes(self):
        Expense.objects.create(
            category=Expense.Category.OTHER,
            amount=Decimal('120.50'),
            description='=SUM(A1:A2)',
            date=date(2026, 11, 16),
        )
        response = self.client.get('/api/expenses/export/csv/')
        self.assertEqual(response.status_code, 200)
        body = response.content.decode('utf-8')
        self.assertIn("'=SUM(A1:A2)", body)
        self.assertNotIn(',=SUM(A1:A2)', body)

    def test_pdf_export_succeeds_with_decimal_totals(self):
        Expense.objects.create(category=Expense.Category.INGREDIENT, amount=Decimal('0.10'), description='Flour', date=date(2026, 11, 16))
        Expense.objects.create(category=Expense.Category.PACKAGING, amount=Decimal('0.20'), description='Boxes', date=date(2026, 11, 16))
        response = self.client.get('/api/expenses/export/pdf/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response['Content-Type'], 'application/pdf')
        self.assertTrue(response.content.startswith(b'%PDF-'))
