from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('shop', '0004_meetup_places'),
    ]

    operations = [
        migrations.AddField(
            model_name='shopsettings',
            name='payment_instructions',
            field=models.TextField(blank=True, default='', max_length=600),
        ),
    ]
