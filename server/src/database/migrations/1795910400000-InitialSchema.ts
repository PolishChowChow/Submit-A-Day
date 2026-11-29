import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1795910400000 implements MigrationInterface {
  name = 'InitialSchema1795910400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TABLE \`users\` (
                \`id\` varchar(36) NOT NULL,
                \`email\` varchar(254) NOT NULL,
                \`name\` varchar(100) NOT NULL,
                \`passwordHash\` varchar(255) NULL,
                \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
                UNIQUE INDEX \`IDX_97672ac88f789774dd47f7c8be\` (\`email\`),
                PRIMARY KEY (\`id\`)
            ) ENGINE = InnoDB
        `);
    await queryRunner.query(`
            CREATE TABLE \`days\` (
                \`id\` varchar(36) NOT NULL,
                \`userId\` varchar(36) NOT NULL,
                \`date\` date NOT NULL,
                \`note\` text NULL,
                \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
                UNIQUE INDEX \`uq_days_user_date\` (\`userId\`, \`date\`),
                PRIMARY KEY (\`id\`)
            ) ENGINE = InnoDB
        `);
    await queryRunner.query(`
            CREATE TABLE \`day_tasks\` (
                \`id\` varchar(36) NOT NULL,
                \`dayId\` varchar(36) NOT NULL,
                \`taskId\` char(36) NOT NULL,
                \`title\` varchar(200) NOT NULL,
                \`completed\` tinyint NOT NULL,
                \`position\` smallint UNSIGNED NOT NULL,
                INDEX \`IDX_eda8f80ad1e443f2e5c029fcab\` (\`dayId\`, \`position\`),
                PRIMARY KEY (\`id\`)
            ) ENGINE = InnoDB
        `);
    await queryRunner.query(`
            CREATE TABLE \`tasks\` (
                \`id\` varchar(36) NOT NULL,
                \`userId\` varchar(36) NOT NULL,
                \`title\` varchar(200) NOT NULL,
                \`position\` smallint UNSIGNED NOT NULL DEFAULT '0',
                \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
                INDEX \`IDX_38e3c624f46568ba060338e5e2\` (\`userId\`, \`position\`),
                INDEX \`IDX_f9178dd1e75d63d32464e46640\` (\`userId\`, \`createdAt\`),
                PRIMARY KEY (\`id\`)
            ) ENGINE = InnoDB
        `);
    await queryRunner.query(`
            CREATE TABLE \`oauth_accounts\` (
                \`id\` varchar(36) NOT NULL,
                \`userId\` varchar(36) NOT NULL,
                \`provider\` varchar(20) NOT NULL,
                \`providerUserId\` varchar(64) NOT NULL,
                \`username\` varchar(100) NOT NULL,
                \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
                UNIQUE INDEX \`uq_oauth_user_provider\` (\`userId\`, \`provider\`),
                UNIQUE INDEX \`uq_oauth_provider_account\` (\`provider\`, \`providerUserId\`),
                PRIMARY KEY (\`id\`)
            ) ENGINE = InnoDB
        `);
    await queryRunner.query(`
            ALTER TABLE \`days\`
            ADD CONSTRAINT \`FK_3c6ff9e77fd365976dad4bb94c1\` FOREIGN KEY (\`userId\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE \`day_tasks\`
            ADD CONSTRAINT \`FK_66d7bce880bc872414809e7e859\` FOREIGN KEY (\`dayId\`) REFERENCES \`days\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE \`tasks\`
            ADD CONSTRAINT \`FK_166bd96559cb38595d392f75a35\` FOREIGN KEY (\`userId\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE \`oauth_accounts\`
            ADD CONSTRAINT \`FK_4c22f13249ce02f89dc6d226e9c\` FOREIGN KEY (\`userId\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE \`oauth_accounts\` DROP FOREIGN KEY \`FK_4c22f13249ce02f89dc6d226e9c\`
        `);
    await queryRunner.query(`
            ALTER TABLE \`tasks\` DROP FOREIGN KEY \`FK_166bd96559cb38595d392f75a35\`
        `);
    await queryRunner.query(`
            ALTER TABLE \`day_tasks\` DROP FOREIGN KEY \`FK_66d7bce880bc872414809e7e859\`
        `);
    await queryRunner.query(`
            ALTER TABLE \`days\` DROP FOREIGN KEY \`FK_3c6ff9e77fd365976dad4bb94c1\`
        `);
    await queryRunner.query(`
            DROP INDEX \`uq_oauth_provider_account\` ON \`oauth_accounts\`
        `);
    await queryRunner.query(`
            DROP INDEX \`uq_oauth_user_provider\` ON \`oauth_accounts\`
        `);
    await queryRunner.query(`
            DROP TABLE \`oauth_accounts\`
        `);
    await queryRunner.query(`
            DROP INDEX \`IDX_f9178dd1e75d63d32464e46640\` ON \`tasks\`
        `);
    await queryRunner.query(`
            DROP INDEX \`IDX_38e3c624f46568ba060338e5e2\` ON \`tasks\`
        `);
    await queryRunner.query(`
            DROP TABLE \`tasks\`
        `);
    await queryRunner.query(`
            DROP INDEX \`IDX_eda8f80ad1e443f2e5c029fcab\` ON \`day_tasks\`
        `);
    await queryRunner.query(`
            DROP TABLE \`day_tasks\`
        `);
    await queryRunner.query(`
            DROP INDEX \`uq_days_user_date\` ON \`days\`
        `);
    await queryRunner.query(`
            DROP TABLE \`days\`
        `);
    await queryRunner.query(`
            DROP INDEX \`IDX_97672ac88f789774dd47f7c8be\` ON \`users\`
        `);
    await queryRunner.query(`
            DROP TABLE \`users\`
        `);
  }
}
